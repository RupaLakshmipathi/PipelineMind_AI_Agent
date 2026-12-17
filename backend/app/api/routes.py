"""FastAPI REST endpoints for PipelineMind AI."""

import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.agent.llm_adapter import LLMAdapter
from app.agent.troubleshooting_agent import TroubleshootingAgent
from app.core.config import Settings, get_settings
from app.core.security import compute_incident_hash, sanitize_untrusted_log, validate_upload_file
from app.db.database import get_db
from app.db.models import (
    EvaluationRun,
    Feedback,
    Incident,
    MemoryRetentionLog,
    Recommendation,
    Resolution,
    SimulatedPipeline,
    SimulatedPipelineRun,
    TroubleshootingAttempt,
)
from app.integrations.band_adapter import BandIntegrationAdapter
from app.memory.hindsight_adapter import HindsightMemoryAdapter
from app.schemas.incident import (
    AnalyzeRequest,
    AttemptCreate,
    AttemptResponse,
    BandMessageRequest,
    EvaluateRequest,
    EvaluationResponse,
    FeedbackCreate,
    FeedbackResponse,
    IncidentCreate,
    IncidentDetailResponse,
    IncidentSummaryResponse,
    RecommendationResponse,
    ResolutionCreate,
    ResolutionResponse,
    SimulationActionRequest,
)
from app.services.classifier import classify_incident
from app.services.log_parser import parse_pipeline_log
from app.simulator.engine import (
    execute_simulated_action,
    get_scenario,
    list_scenarios,
    record_simulated_failure_run,
    seed_simulated_pipelines,
)

router = APIRouter(prefix="/api")


def get_hindsight_adapter(settings: Settings = Depends(get_settings)) -> HindsightMemoryAdapter:
    return HindsightMemoryAdapter(settings=settings)


def get_llm_adapter(settings: Settings = Depends(get_settings)) -> LLMAdapter:
    return LLMAdapter(settings=settings)


def get_troubleshooting_agent(
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
    llm: LLMAdapter = Depends(get_llm_adapter),
    settings: Settings = Depends(get_settings),
) -> TroubleshootingAgent:
    return TroubleshootingAgent(hindsight=hindsight, llm=llm, settings=settings)


def get_band_adapter(
    settings: Settings = Depends(get_settings),
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
    agent: TroubleshootingAgent = Depends(get_troubleshooting_agent),
) -> BandIntegrationAdapter:
    return BandIntegrationAdapter(settings=settings, agent=agent, hindsight=hindsight)


def _slugify_pipeline(name: str) -> str:
    return "_".join(name.strip().lower().split())[:64] or "custom_pipeline"


def _retain_and_log(
    db: Session,
    hindsight: HindsightMemoryAdapter,
    incident: Incident,
    event_type: str,
    document_id: str,
    summary: str,
) -> Dict[str, Any]:
    """Call Hindsight retain and persist audit record in MemoryRetentionLog."""
    retention = hindsight.retain_incident_experience(
        incident=incident,
        attempts=list(incident.attempts),
        resolutions=list(incident.resolutions),
        feedbacks=list(incident.feedbacks),
        document_id=document_id,
        event_type=event_type,
    )
    existing_log = (
        db.query(MemoryRetentionLog)
        .filter(MemoryRetentionLog.document_id == retention.document_id)
        .first()
    )
    if existing_log:
        existing_log.status = "RETAINED" if retention.success else "FAILED"
        existing_log.error_message = retention.error
        existing_log.summary = summary
    else:
        db.add(
            MemoryRetentionLog(
                retention_id=f"RET-{uuid.uuid4().hex[:8].upper()}",
                incident_id=incident.incident_id,
                bank_id=retention.bank_id,
                document_id=retention.document_id,
                event_type=event_type,
                status="RETAINED" if retention.success else "FAILED",
                summary=summary,
                error_message=retention.error,
            )
        )
    if retention.success:
        incident.memory_retained = True
        docs = list(incident.hindsight_document_ids or [])
        if retention.document_id not in docs:
            docs.append(retention.document_id)
        incident.hindsight_document_ids = docs

    db.commit()
    return {
        "success": retention.success,
        "bank_id": retention.bank_id,
        "document_id": retention.document_id,
        "items_count": retention.items_count,
        "error": retention.error,
    }


@router.get("/health")
def health_check(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
    llm: LLMAdapter = Depends(get_llm_adapter),
    band: BandIntegrationAdapter = Depends(get_band_adapter),
) -> Dict[str, Any]:
    """Check health of backend, database, Hindsight, LLM provider, and Band integration (no secrets exposed)."""
    db_ok = False
    db_error: Optional[str] = None
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception as exc:
        db_error = str(exc)

    hs_status = hindsight.health_check()
    llm_status = llm.health_check()
    band_status = band.health_check()

    return {
        "status": "ok" if db_ok else "degraded",
        "app_name": settings.app_name,
        "environment": settings.app_env,
        "database": {
            "available": db_ok,
            "dialect": db.bind.dialect.name if db.bind else "unknown",
            "error": db_error,
        },
        "hindsight": {
            "available": hs_status.available,
            "base_url": hs_status.base_url,
            "bank_id": hs_status.bank_id,
            "version": hs_status.version,
            "error": hs_status.error,
        },
        "llm": {
            "provider": llm_status.provider,
            "model": llm_status.model,
            "configured": llm_status.configured,
            "available": llm_status.available,
            "fallback_enabled": settings.llm_allow_heuristic_fallback,
            "error": llm_status.error,
        },
        "band": {
            "enabled": band_status.enabled,
            "configured": band_status.configured,
            "sdk_installed": band_status.sdk_installed,
            "connected": band_status.connected,
            "base_url": band_status.base_url,
            "error": band_status.error,
        },
    }


@router.get("/dashboard")
def get_dashboard(
    db: Session = Depends(get_db),
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
) -> Dict[str, Any]:
    """Aggregate real database statistics and simulated pipeline metrics."""
    seed_simulated_pipelines(db)

    total_incidents = db.query(func.count(Incident.incident_id)).scalar() or 0
    open_incidents = db.query(func.count(Incident.incident_id)).filter(Incident.status == "OPEN").scalar() or 0
    investigating_incidents = db.query(func.count(Incident.incident_id)).filter(Incident.status == "INVESTIGATING").scalar() or 0
    resolved_incidents = db.query(func.count(Incident.incident_id)).filter(Incident.status == "RESOLVED").scalar() or 0
    retained_incidents = db.query(func.count(Incident.incident_id)).filter(Incident.memory_retained.is_(True)).scalar() or 0

    pipelines = db.query(SimulatedPipeline).all()
    total_pipelines = len(pipelines)
    successful_runs = sum(p.successful_runs for p in pipelines)
    failed_runs = sum(p.failed_runs for p in pipelines)

    cat_rows = (
        db.query(Incident.failure_category, func.count(Incident.incident_id))
        .group_by(Incident.failure_category)
        .all()
    )
    failure_categories = [{"category": cat, "count": cnt} for cat, cnt in cat_rows]

    recent_incidents = (
        db.query(Incident).order_by(Incident.created_at.desc()).limit(8).all()
    )
    recent_recs = (
        db.query(Recommendation).order_by(Recommendation.created_at.desc()).limit(5).all()
    )
    recent_retentions = (
        db.query(MemoryRetentionLog).order_by(MemoryRetentionLog.created_at.desc()).limit(5).all()
    )
    hs_health = hindsight.health_check()

    return {
        "incidents": {
            "total": total_incidents,
            "open": open_incidents,
            "investigating": investigating_incidents,
            "resolved": resolved_incidents,
            "retained_in_hindsight": retained_incidents,
        },
        "pipelines_simulated": {
            "is_simulated": True,
            "total_pipelines": total_pipelines,
            "successful_runs": successful_runs,
            "failed_runs": failed_runs,
        },
        "failure_categories": failure_categories,
        "recent_incidents": [IncidentSummaryResponse.model_validate(i) for i in recent_incidents],
        "recent_recommendations": [RecommendationResponse.model_validate(r) for r in recent_recs],
        "recent_retentions": [
            {
                "retention_id": r.retention_id,
                "incident_id": r.incident_id,
                "event_type": r.event_type,
                "status": r.status,
                "summary": r.summary,
                "error_message": r.error_message,
                "created_at": r.created_at,
            }
            for r in recent_retentions
        ],
        "hindsight_status": {
            "available": hs_health.available,
            "bank_id": hs_health.bank_id,
            "error": hs_health.error,
        },
    }


def _create_incident_record(
    db: Session,
    payload: IncidentCreate,
    log_filename: Optional[str] = None,
) -> Incident:
    cleaned_error, _ = sanitize_untrusted_log(payload.error_message)
    cleaned_log, _ = sanitize_untrusted_log(payload.log_content)
    pipeline_id = payload.pipeline_id or _slugify_pipeline(payload.pipeline_name)
    parsed = parse_pipeline_log(
        cleaned_log,
        fallback_error_message=cleaned_error,
        fallback_pipeline_name=payload.pipeline_name,
    )
    classification = classify_incident(cleaned_error, cleaned_log, parsed_metadata=parsed)

    incident = Incident(
        incident_id=f"INC-{uuid.uuid4().hex[:8].upper()}",
        pipeline_id=pipeline_id,
        pipeline_name=payload.pipeline_name,
        pipeline_type=payload.pipeline_type,
        title=payload.title,
        description=payload.description,
        failure_category=classification.category,
        classification_confidence=classification.confidence,
        classification_explanation=classification.explanation,
        error_message=cleaned_error,
        log_content=cleaned_log,
        log_filename=log_filename,
        parsed_metadata={k: v for k, v in parsed.items() if k != "cleaned_log"},
        environment=payload.environment,
        source_system=payload.source_system,
        destination_system=payload.destination_system,
        execution_timestamp=payload.execution_timestamp,
        observations=payload.observations,
        is_simulated=payload.is_simulated,
        scenario_id=payload.scenario_id,
        content_hash=compute_incident_hash(pipeline_id, cleaned_error, cleaned_log),
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    return incident


@router.post("/incidents", response_model=IncidentDetailResponse, status_code=status.HTTP_201_CREATED)
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db)) -> Incident:
    """Create a new pipeline incident record (FR-01)."""
    return _create_incident_record(db, payload)


@router.post("/incidents/upload", response_model=IncidentDetailResponse, status_code=status.HTTP_201_CREATED)
async def upload_incident_log(
    title: str = Form(...),
    pipeline_name: str = Form(...),
    error_message: str = Form(...),
    pipeline_type: str = Form("ETL"),
    environment: str = Form("development"),
    description: str = Form(""),
    source_system: Optional[str] = Form(None),
    destination_system: Optional[str] = Form(None),
    observations: str = Form(""),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Incident:
    """Upload a pipeline log file with type & size validation and create an incident."""
    content_bytes = await file.read()
    filename, decoded_log = validate_upload_file(
        file=file,
        content_bytes=content_bytes,
        allowed_extensions=settings.allowed_extension_set,
        max_bytes=settings.max_log_upload_bytes,
    )
    payload = IncidentCreate(
        title=title,
        pipeline_name=pipeline_name,
        pipeline_type=pipeline_type,
        description=description,
        error_message=error_message,
        log_content=decoded_log,
        environment=environment,
        source_system=source_system,
        destination_system=destination_system,
        observations=observations,
    )
    return _create_incident_record(db, payload, log_filename=filename)


@router.get("/incidents", response_model=List[IncidentSummaryResponse])
def list_incidents(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    pipeline_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> List[Incident]:
    """List stored incidents with optional filters."""
    query = db.query(Incident)
    if status_filter:
        query = query.filter(Incident.status == status_filter.upper())
    if category:
        query = query.filter(Incident.failure_category == category.upper())
    if pipeline_id:
        query = query.filter(Incident.pipeline_id == pipeline_id)
    return query.order_by(Incident.created_at.desc()).all()


@router.get("/incidents/{incident_id}", response_model=IncidentDetailResponse)
def get_incident(incident_id: str, db: Session = Depends(get_db)) -> Incident:
    """Retrieve full incident details by ID (FR-02)."""
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")
    return incident


@router.post("/incidents/{incident_id}/analyse", response_model=RecommendationResponse)
@router.post("/incidents/{incident_id}/recommend", response_model=RecommendationResponse)
def analyse_and_recommend(
    incident_id: str,
    body: AnalyzeRequest = AnalyzeRequest(),
    db: Session = Depends(get_db),
    agent: TroubleshootingAgent = Depends(get_troubleshooting_agent),
) -> Recommendation:
    """
    Analyse incident logs, classify failure, optionally recall Hindsight memories (ON vs OFF),
    and generate a structured troubleshooting recommendation (FR-03..FR-08, FR-14, FR-15).
    """
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")

    incident, rec = agent.investigate_and_recommend(incident, memory_mode=body.memory_mode)
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec


@router.post("/incidents/{incident_id}/attempts", response_model=AttemptResponse, status_code=status.HTTP_201_CREATED)
def record_attempt(
    incident_id: str,
    body: AttemptCreate,
    db: Session = Depends(get_db),
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
) -> TroubleshootingAttempt:
    """Record a troubleshooting attempt (including FAILED attempts) and optionally retain in Hindsight (FR-09)."""
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")

    attempt = TroubleshootingAttempt(
        attempt_id=f"ATT-{uuid.uuid4().hex[:8].upper()}",
        incident_id=incident_id,
        action=body.action.strip(),
        reason=body.reason.strip(),
        conditions=body.conditions.strip(),
        result=body.result,
        notes=body.notes.strip(),
    )
    db.add(attempt)
    if incident.status == "OPEN":
        incident.status = "INVESTIGATING"
    db.commit()
    db.refresh(attempt)
    db.refresh(incident)

    if body.retain_to_memory:
        ret = _retain_and_log(
            db=db,
            hindsight=hindsight,
            incident=incident,
            event_type="ATTEMPT_RECORDED",
            document_id=f"{incident.incident_id}-attempt-{attempt.attempt_id}",
            summary=f"Attempt {attempt.attempt_id}: {attempt.action} -> {attempt.result}",
        )
        attempt.retained_in_hindsight = ret["success"]
        db.commit()
        db.refresh(attempt)

    return attempt


@router.get("/incidents/{incident_id}/attempts", response_model=List[AttemptResponse])
def list_attempts(incident_id: str, db: Session = Depends(get_db)) -> List[TroubleshootingAttempt]:
    """Retrieve troubleshooting attempt history for an incident."""
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")
    return list(incident.attempts)


@router.post("/incidents/{incident_id}/resolution", response_model=ResolutionResponse, status_code=status.HTTP_201_CREATED)
def record_resolution(
    incident_id: str,
    body: ResolutionCreate,
    db: Session = Depends(get_db),
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
) -> Resolution:
    """
    Record an incident resolution with verification status (FR-10, BR-01).
    Only marks incident RESOLVED when outcome is SUCCESS and verification_status is verified.
    """
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")

    res = Resolution(
        resolution_id=f"RES-{uuid.uuid4().hex[:8].upper()}",
        incident_id=incident_id,
        root_cause=body.root_cause.strip(),
        fix_description=body.fix_description.strip(),
        verification_status=body.verification_status,
        outcome=body.outcome,
        supporting_notes=body.supporting_notes.strip(),
        conditions=body.conditions.strip(),
    )
    db.add(res)
    incident.root_cause = body.root_cause.strip()
    if body.outcome == "SUCCESS" and body.verification_status in ("ENGINEER_VERIFIED", "TEST_VERIFIED"):
        incident.status = "RESOLVED"
    else:
        incident.status = "INVESTIGATING"
    db.commit()
    db.refresh(res)
    db.refresh(incident)

    if body.retain_to_memory:
        ret = _retain_and_log(
            db=db,
            hindsight=hindsight,
            incident=incident,
            event_type="RESOLUTION_RECORDED",
            document_id=f"{incident.incident_id}-resolution-{res.resolution_id}",
            summary=f"Resolution {res.resolution_id}: {res.fix_description} [{res.verification_status}]",
        )
        res.retained_in_hindsight = ret["success"]
        db.commit()
        db.refresh(res)

    return res


@router.post("/recommendations/{recommendation_id}/feedback", response_model=FeedbackResponse, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    recommendation_id: str,
    body: FeedbackCreate,
    db: Session = Depends(get_db),
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
) -> Feedback:
    """Record engineer feedback/correction on a recommendation while preserving the original (FR-12, BR-08)."""
    rec = db.get(Recommendation, recommendation_id)
    if not rec:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Recommendation '{recommendation_id}' not found.",
        )
    incident = db.get(Incident, rec.incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent incident not found.")

    fb = Feedback(
        feedback_id=f"FDB-{uuid.uuid4().hex[:8].upper()}",
        recommendation_id=rec.recommendation_id,
        incident_id=rec.incident_id,
        feedback_type=body.feedback_type,
        original_recommendation=rec.action,
        correction=body.correction.strip(),
        outcome=body.outcome,
        notes=body.notes.strip(),
        source=body.source,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    db.refresh(incident)

    if body.retain_to_memory:
        ret = _retain_and_log(
            db=db,
            hindsight=hindsight,
            incident=incident,
            event_type="FEEDBACK_RECORDED",
            document_id=f"{incident.incident_id}-feedback-{fb.feedback_id}",
            summary=f"Feedback {fb.feedback_id} ({fb.feedback_type}) on {rec.recommendation_id}",
        )
        fb.retained_in_hindsight = ret["success"]
        db.commit()
        db.refresh(fb)

    return fb


@router.post("/incidents/{incident_id}/retain")
def retain_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
) -> Dict[str, Any]:
    """Explicitly retain full incident experience (attempts, failed actions, resolutions, feedback) in Hindsight (FR-11)."""
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")

    result = _retain_and_log(
        db=db,
        hindsight=hindsight,
        incident=incident,
        event_type="FULL_EXPERIENCE",
        document_id=f"{incident.incident_id}-full-experience",
        summary=f"Full experience retained for {incident.incident_id} ({incident.pipeline_name})",
    )
    if not result["success"]:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "message": "Database records are preserved, but Hindsight retention failed.",
                "hindsight_error": result["error"],
                "document_id": result["document_id"],
            },
        )
    return result


@router.post("/evaluate", response_model=EvaluationResponse)
def run_memory_comparison(
    body: EvaluateRequest,
    db: Session = Depends(get_db),
    agent: TroubleshootingAgent = Depends(get_troubleshooting_agent),
) -> Dict[str, Any]:
    """Run Memory OFF vs Memory ON comparison on the same incident (FR-16, UC-09)."""
    incident = db.get(Incident, body.incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{body.incident_id}' not found.")

    incident, rec_off = agent.investigate_and_recommend(incident, memory_mode="OFF")
    db.add(rec_off)
    db.commit()
    db.refresh(rec_off)

    incident, rec_on = agent.investigate_and_recommend(incident, memory_mode="ON")
    db.add(rec_on)
    db.commit()
    db.refresh(rec_on)

    comparison_summary = {
        "memory_off_action": rec_off.action,
        "memory_on_action": rec_on.action,
        "historical_incidents_retrieved": len(rec_on.historical_incidents),
        "prior_failed_attempts_surfaced": len(rec_on.prior_failed_attempts),
        "prior_successful_fixes_surfaced": len(rec_on.prior_successful_fixes),
        "evidence_references": rec_on.evidence_references,
        "memory_retrieved": rec_on.memory_retrieved,
        "memory_error": rec_on.memory_error,
        "changed_condition_detected": rec_on.changed_condition_detected,
        "recommendations_differ": rec_off.action != rec_on.action or rec_off.reason != rec_on.reason,
    }
    metrics = {
        "classification_category": incident.failure_category,
        "memory_off_confidence": rec_off.confidence,
        "memory_on_confidence": rec_on.confidence,
        "evidence_supported_memory_on": bool(rec_on.supporting_log_evidence and (rec_on.memory_retrieved or rec_on.prior_failed_attempts)),
        "repeated_failed_action_avoided": bool(rec_on.prior_failed_attempts and "restart" not in rec_on.action.lower().split("before")[0]),
        "is_simulated": incident.is_simulated,
    }

    eval_run = EvaluationRun(
        evaluation_id=f"EVAL-{uuid.uuid4().hex[:8].upper()}",
        incident_id=incident.incident_id,
        memory_off_recommendation_id=rec_off.recommendation_id,
        memory_on_recommendation_id=rec_on.recommendation_id,
        comparison_summary=comparison_summary,
        metrics=metrics,
        is_simulated=incident.is_simulated,
    )
    db.add(eval_run)
    db.commit()
    db.refresh(eval_run)

    return {
        "evaluation_id": eval_run.evaluation_id,
        "incident_id": eval_run.incident_id,
        "memory_off_recommendation_id": eval_run.memory_off_recommendation_id,
        "memory_on_recommendation_id": eval_run.memory_on_recommendation_id,
        "memory_off": RecommendationResponse.model_validate(rec_off),
        "memory_on": RecommendationResponse.model_validate(rec_on),
        "comparison_summary": comparison_summary,
        "metrics": metrics,
        "is_simulated": eval_run.is_simulated,
        "created_at": eval_run.created_at,
    }


@router.get("/evaluate/{evaluation_id}", response_model=EvaluationResponse)
def get_evaluation(evaluation_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    eval_run = db.get(EvaluationRun, evaluation_id)
    if not eval_run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Evaluation '{evaluation_id}' not found.")
    rec_off = db.get(Recommendation, eval_run.memory_off_recommendation_id) if eval_run.memory_off_recommendation_id else None
    rec_on = db.get(Recommendation, eval_run.memory_on_recommendation_id) if eval_run.memory_on_recommendation_id else None
    return {
        "evaluation_id": eval_run.evaluation_id,
        "incident_id": eval_run.incident_id,
        "memory_off_recommendation_id": eval_run.memory_off_recommendation_id,
        "memory_on_recommendation_id": eval_run.memory_on_recommendation_id,
        "memory_off": RecommendationResponse.model_validate(rec_off) if rec_off else None,
        "memory_on": RecommendationResponse.model_validate(rec_on) if rec_on else None,
        "comparison_summary": eval_run.comparison_summary,
        "metrics": eval_run.metrics,
        "is_simulated": eval_run.is_simulated,
        "created_at": eval_run.created_at,
    }


@router.get("/evaluations")
def list_evaluations(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    runs = db.query(EvaluationRun).order_by(EvaluationRun.created_at.desc()).limit(20).all()
    return [
        {
            "evaluation_id": r.evaluation_id,
            "incident_id": r.incident_id,
            "comparison_summary": r.comparison_summary,
            "metrics": r.metrics,
            "is_simulated": r.is_simulated,
            "created_at": r.created_at,
        }
        for r in runs
    ]


@router.get("/memory/insights")
def get_memory_insights(
    db: Session = Depends(get_db),
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
) -> Dict[str, Any]:
    """Display remembered incidents, failed attempts, verified fixes, feedback, and live Hindsight units."""
    hs_health = hindsight.health_check()
    bank_memories = hindsight.list_bank_memories(limit=50) if hs_health.available else {"success": False, "items": [], "total": 0, "error": hs_health.error}

    failed_attempts = (
        db.query(TroubleshootingAttempt)
        .filter(TroubleshootingAttempt.result == "FAILED")
        .order_by(TroubleshootingAttempt.created_at.desc())
        .limit(25)
        .all()
    )
    verified_resolutions = (
        db.query(Resolution)
        .filter(Resolution.outcome == "SUCCESS")
        .order_by(Resolution.created_at.desc())
        .limit(25)
        .all()
    )
    feedback_list = db.query(Feedback).order_by(Feedback.created_at.desc()).limit(25).all()
    retention_logs = db.query(MemoryRetentionLog).order_by(MemoryRetentionLog.created_at.desc()).limit(30).all()
    changed_recs = (
        db.query(Recommendation)
        .filter(Recommendation.changed_condition_detected.is_(True))
        .order_by(Recommendation.created_at.desc())
        .limit(10)
        .all()
    )
    cat_counts = (
        db.query(Incident.failure_category, func.count(Incident.incident_id))
        .group_by(Incident.failure_category)
        .all()
    )

    return {
        "hindsight_health": {
            "available": hs_health.available,
            "base_url": hs_health.base_url,
            "bank_id": hs_health.bank_id,
            "version": hs_health.version,
            "error": hs_health.error,
        },
        "hindsight_memories": bank_memories,
        "recurring_patterns": [{"category": c, "count": n} for c, n in cat_counts],
        "failed_attempts": [AttemptResponse.model_validate(a) for a in failed_attempts],
        "successful_fixes": [ResolutionResponse.model_validate(r) for r in verified_resolutions],
        "feedback_history": [FeedbackResponse.model_validate(f) for f in feedback_list],
        "changed_condition_events": [RecommendationResponse.model_validate(r) for r in changed_recs],
        "retention_logs": [
            {
                "retention_id": l.retention_id,
                "incident_id": l.incident_id,
                "bank_id": l.bank_id,
                "document_id": l.document_id,
                "event_type": l.event_type,
                "status": l.status,
                "summary": l.summary,
                "error_message": l.error_message,
                "created_at": l.created_at,
            }
            for l in retention_logs
        ],
    }


@router.post("/memory/reflect")
def reflect_memory(
    body: Dict[str, str],
    hindsight: HindsightMemoryAdapter = Depends(get_hindsight_adapter),
) -> Dict[str, Any]:
    """Query Hindsight reflect() over accumulated incident history."""
    query = (body.get("query") or "").strip()
    if not query:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Query cannot be empty.")
    result = hindsight.reflect_on_incident_history(query=query)
    if not result.get("success"):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=result.get("error") or "Hindsight reflect failed.",
        )
    return result


# --- Simulated ETL/ELT Pipelines & Scenarios ---


@router.get("/pipelines")
def list_simulated_pipelines(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """List simulated ETL/ELT pipelines and recent runs (clearly labeled as simulated)."""
    seed_simulated_pipelines(db)
    pipelines = db.query(SimulatedPipeline).order_by(SimulatedPipeline.pipeline_id.asc()).all()
    runs = db.query(SimulatedPipelineRun).order_by(SimulatedPipelineRun.finished_at.desc()).limit(20).all()
    return {
        "is_simulated": True,
        "pipelines": [
            {
                "pipeline_id": p.pipeline_id,
                "pipeline_name": p.pipeline_name,
                "pipeline_type": p.pipeline_type,
                "environment": p.environment,
                "source_system": p.source_system,
                "destination_system": p.destination_system,
                "status": p.status,
                "config_state": p.config_state,
                "total_runs": p.total_runs,
                "successful_runs": p.successful_runs,
                "failed_runs": p.failed_runs,
                "last_run_at": p.last_run_at,
                "last_error": p.last_error,
                "is_simulated": p.is_simulated,
            }
            for p in pipelines
        ],
        "recent_runs": [
            {
                "run_id": r.run_id,
                "pipeline_id": r.pipeline_id,
                "scenario_id": r.scenario_id,
                "status": r.status,
                "error_message": r.error_message,
                "log_output": r.log_output,
                "incident_id": r.incident_id,
                "is_simulated": r.is_simulated,
                "finished_at": r.finished_at,
            }
            for r in runs
        ],
    }


@router.get("/scenarios")
def get_scenarios() -> Dict[str, Any]:
    """Return reproducible synthetic failure scenarios."""
    return {"is_simulated": True, "scenarios": list_scenarios()}


@router.post("/scenarios/{scenario_id}/trigger", status_code=status.HTTP_201_CREATED)
def trigger_scenario(scenario_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Trigger a reproducible simulated pipeline failure and create an incident."""
    scenario = get_scenario(scenario_id)
    if not scenario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Scenario '{scenario_id}' not found.")

    payload = IncidentCreate(
        title=scenario["title"],
        pipeline_id=scenario["pipeline_id"],
        pipeline_name=scenario["pipeline_name"],
        pipeline_type=scenario["pipeline_type"],
        description=scenario["description"],
        error_message=scenario["error_message"],
        log_content=scenario["log_content"],
        environment=scenario["environment"],
        source_system=scenario["source_system"],
        destination_system=scenario["destination_system"],
        is_simulated=True,
        scenario_id=scenario_id,
    )
    incident = _create_incident_record(db, payload)
    run = record_simulated_failure_run(db, scenario_id=scenario_id, incident_id=incident.incident_id)
    return {
        "is_simulated": True,
        "scenario_id": scenario_id,
        "run_id": run.run_id if run else None,
        "incident": IncidentDetailResponse.model_validate(incident),
        "available_actions": scenario["available_actions"],
    }


@router.post("/pipelines/{pipeline_id}/actions")
def run_simulated_pipeline_action(
    pipeline_id: str,
    body: SimulationActionRequest,
    scenario_id: Optional[str] = Query(default=None),
    incident_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Execute a human-approved action in the ETL simulator and return reproducible run logs."""
    try:
        return execute_simulated_action(
            db=db,
            pipeline_id=pipeline_id,
            action_id=body.action_id,
            human_approved=body.human_approved,
            scenario_id=scenario_id,
            incident_id=incident_id,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


# --- Band Collaboration Endpoints ---


@router.get("/band/status")
def band_status(band: BandIntegrationAdapter = Depends(get_band_adapter)) -> Dict[str, Any]:
    st = band.health_check()
    return {
        "enabled": st.enabled,
        "configured": st.configured,
        "sdk_installed": st.sdk_installed,
        "connected": st.connected,
        "base_url": st.base_url,
        "agent_id_set": st.agent_id_set,
        "room_id_set": st.room_id_set,
        "error": st.error,
    }


@router.post("/band/message")
def handle_band_message(
    body: BandMessageRequest,
    db: Session = Depends(get_db),
    band: BandIntegrationAdapter = Depends(get_band_adapter),
) -> Dict[str, Any]:
    """Receive an engineer message or correction from Band (or local Band workflow bridge)."""
    return band.process_room_message(
        db=db,
        room_id=body.room_id,
        sender=body.sender,
        message=body.message,
        incident_id=body.incident_id,
        recommendation_id=body.recommendation_id,
    )
