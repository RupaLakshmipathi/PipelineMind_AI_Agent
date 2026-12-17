"""Band AI Desktop & SDK integration adapter (band-sdk v9.3.1)."""

import logging
import re
import uuid
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

import httpx
from sqlalchemy.orm import Session

from app.agent.llm_adapter import _is_real_key
from app.agent.troubleshooting_agent import TroubleshootingAgent
from app.core.config import Settings, get_settings
from app.core.logging import redact_secrets
from app.core.security import compute_incident_hash, sanitize_untrusted_log
from app.db.models import Feedback, Incident, MemoryRetentionLog, Recommendation
from app.memory.hindsight_adapter import HindsightMemoryAdapter

logger = logging.getLogger(__name__)

REC_ID_RE = re.compile(r"\b(REC-[A-Za-z0-9]+)\b", re.IGNORECASE)
INC_ID_RE = re.compile(r"\b(INC-[A-Za-z0-9]+)\b", re.IGNORECASE)


@dataclass
class BandHealthStatus:
    enabled: bool
    configured: bool
    sdk_installed: bool
    base_url: str
    agent_id_set: bool
    room_id_set: bool
    connected: bool
    error: Optional[str] = None


class BandIntegrationAdapter:
    """
    Handles Band human-agent collaboration events:
    - Validates Band configuration & connectivity via GET /api/v1/agent/me
    - Processes incoming room questions/incident updates via PipelineMind backend
    - Forwards engineer feedback/corrections to backend DB and Hindsight
    - Optionally posts responses back to Band REST API when configured
    """

    def __init__(
        self,
        settings: Optional[Settings] = None,
        agent: Optional[TroubleshootingAgent] = None,
        hindsight: Optional[HindsightMemoryAdapter] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.hindsight = hindsight or HindsightMemoryAdapter(settings=self.settings)
        self.agent = agent or TroubleshootingAgent(hindsight=self.hindsight, settings=self.settings)

    def _is_configured(self) -> bool:
        return (
            bool(self.settings.band_agent_id.strip())
            and not self.settings.band_agent_id.strip().startswith("your-")
            and _is_real_key(self.settings.band_api_key)
        )

    def health_check(self) -> BandHealthStatus:
        try:
            import band  # noqa: F401
            sdk_installed = True
        except ImportError:
            sdk_installed = False

        configured = self._is_configured()
        base_url = self.settings.band_base_url.rstrip("/")
        agent_id_set = bool(self.settings.band_agent_id.strip()) and not self.settings.band_agent_id.strip().startswith("your-")
        room_id_set = bool(self.settings.band_room_id.strip()) and not self.settings.band_room_id.strip().startswith("your-")

        if not self.settings.band_enabled:
            return BandHealthStatus(
                enabled=False,
                configured=configured,
                sdk_installed=sdk_installed,
                base_url=base_url,
                agent_id_set=agent_id_set,
                room_id_set=room_id_set,
                connected=False,
                error="BAND_ENABLED=false. Configure BAND_ENABLED=true, BAND_AGENT_ID, and BAND_API_KEY for live Band Desktop rooms.",
            )

        if not configured:
            return BandHealthStatus(
                enabled=True,
                configured=False,
                sdk_installed=sdk_installed,
                base_url=base_url,
                agent_id_set=agent_id_set,
                room_id_set=room_id_set,
                connected=False,
                error="Missing valid BAND_AGENT_ID or BAND_API_KEY.",
            )

        try:
            resp = httpx.get(
                f"{base_url}/api/v1/agent/me",
                headers={"X-API-Key": self.settings.band_api_key.strip()},
                timeout=5.0,
            )
            if resp.status_code == 200:
                return BandHealthStatus(
                    enabled=True,
                    configured=True,
                    sdk_installed=sdk_installed,
                    base_url=base_url,
                    agent_id_set=agent_id_set,
                    room_id_set=room_id_set,
                    connected=True,
                )
            return BandHealthStatus(
                enabled=True,
                configured=True,
                sdk_installed=sdk_installed,
                base_url=base_url,
                agent_id_set=agent_id_set,
                room_id_set=room_id_set,
                connected=False,
                error=f"Band API /me returned HTTP {resp.status_code}.",
            )
        except Exception as exc:
            return BandHealthStatus(
                enabled=True,
                configured=True,
                sdk_installed=sdk_installed,
                base_url=base_url,
                agent_id_set=agent_id_set,
                room_id_set=room_id_set,
                connected=False,
                error=redact_secrets(str(exc), [self.settings.band_api_key]),
            )

    def post_to_band_room(self, room_id: str, content: str) -> Dict[str, Any]:
        """Attempt to post a message to a live Band room via REST API when enabled & configured."""
        if not self.settings.band_enabled or not self._is_configured():
            return {
                "posted_to_band": False,
                "reason": "Band live transport not configured; response returned to local bridge.",
            }
        try:
            resp = httpx.post(
                f"{self.settings.band_base_url.rstrip('/')}/api/v1/agent/messages",
                headers={
                    "X-API-Key": self.settings.band_api_key.strip(),
                    "Content-Type": "application/json",
                },
                json={"chat_id": room_id, "content": content},
                timeout=10.0,
            )
            resp.raise_for_status()
            return {"posted_to_band": True, "status_code": resp.status_code}
        except Exception as exc:
            err = redact_secrets(str(exc), [self.settings.band_api_key])
            logger.warning("Failed to post message to Band room: %s", err)
            return {"posted_to_band": False, "error": err}

    def process_room_message(
        self,
        db: Session,
        *,
        room_id: str,
        sender: str,
        message: str,
        incident_id: Optional[str] = None,
        recommendation_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Process an incoming engineer message from Band:
        - If it references a correction/feedback or recommendation_id, record feedback and retain in Hindsight.
        - If it references an existing incident_id, re-investigate with Memory ON.
        - Otherwise, create a new incident from the room report and investigate with Memory ON.
        """
        cleaned_msg, _ = sanitize_untrusted_log(message)
        lower = cleaned_msg.lower()

        rec_match = REC_ID_RE.search(cleaned_msg)
        inc_match = INC_ID_RE.search(cleaned_msg)
        target_rec_id = recommendation_id or (rec_match.group(1).upper() if rec_match else None)
        target_inc_id = incident_id or (inc_match.group(1).upper() if inc_match else None)

        # Case 1: Feedback / correction turn from Band
        is_feedback_msg = bool(target_rec_id) or any(
            kw in lower for kw in ("correction:", "feedback:", "accept", "reject", "didn't work", "did not work", "worked")
        )
        if is_feedback_msg and (target_rec_id or target_inc_id):
            rec: Optional[Recommendation] = None
            if target_rec_id:
                rec = db.get(Recommendation, target_rec_id)
            if rec is None and target_inc_id:
                rec = (
                    db.query(Recommendation)
                    .filter(Recommendation.incident_id == target_inc_id)
                    .order_by(Recommendation.created_at.desc())
                    .first()
                )
            if rec is not None:
                incident = db.get(Incident, rec.incident_id)
                if "reject" in lower or "didn't work" in lower or "did not work" in lower:
                    fb_type = "REJECT"
                    outcome = "FAILED"
                elif "correction" in lower or "actually" in lower or "instead" in lower:
                    fb_type = "CORRECTION"
                    outcome = "PENDING_VERIFICATION"
                elif "accept" in lower or "worked" in lower or "success" in lower:
                    fb_type = "ACCEPT"
                    outcome = "SUCCESS"
                else:
                    fb_type = "CORRECTION"
                    outcome = "PENDING_VERIFICATION"

                fb = Feedback(
                    feedback_id=f"FDB-{uuid.uuid4().hex[:8].upper()}",
                    recommendation_id=rec.recommendation_id,
                    incident_id=rec.incident_id,
                    feedback_type=fb_type,
                    original_recommendation=rec.action,
                    correction=cleaned_msg,
                    outcome=outcome,
                    notes=f"Submitted via Band room '{room_id}' by {sender}",
                    source="band",
                )
                db.add(fb)
                db.commit()
                db.refresh(fb)

                retention = self.hindsight.retain_incident_experience(
                    incident=incident,
                    attempts=list(incident.attempts),
                    resolutions=list(incident.resolutions),
                    feedbacks=list(incident.feedbacks),
                    document_id=f"{incident.incident_id}-band-fdb-{fb.feedback_id}",
                    event_type="FEEDBACK_RECORDED",
                )
                fb.retained_in_hindsight = retention.success
                if retention.success:
                    incident.memory_retained = True
                    docs = list(incident.hindsight_document_ids or [])
                    if retention.document_id not in docs:
                        docs.append(retention.document_id)
                    incident.hindsight_document_ids = docs
                db.add(
                    MemoryRetentionLog(
                        retention_id=f"RET-{uuid.uuid4().hex[:8].upper()}",
                        incident_id=incident.incident_id,
                        bank_id=retention.bank_id,
                        document_id=retention.document_id,
                        event_type="FEEDBACK_RECORDED",
                        status="RETAINED" if retention.success else "FAILED",
                        summary=f"Band feedback {fb.feedback_id} ({fb_type})",
                        error_message=retention.error,
                    )
                )
                db.commit()

                reply = (
                    f"[PipelineMind] Recorded {fb.feedback_type} feedback ({fb.feedback_id}) for {rec.recommendation_id} "
                    f"(Incident {incident.incident_id}). "
                    + (
                        f"Retained updated experience in Hindsight (doc={retention.document_id})."
                        if retention.success
                        else f"Saved in database; Hindsight retention failed ({retention.error})."
                    )
                )
                delivery = self.post_to_band_room(room_id, reply)
                return {
                    "action": "feedback_recorded",
                    "incident_id": incident.incident_id,
                    "recommendation_id": rec.recommendation_id,
                    "feedback_id": fb.feedback_id,
                    "retained_in_hindsight": retention.success,
                    "retention_error": retention.error,
                    "reply_text": reply,
                    "band_delivery": delivery,
                }

        # Case 2: Investigate existing incident or create new incident from Band message
        incident = db.get(Incident, target_inc_id) if target_inc_id else None
        if incident is None:
            incident = Incident(
                incident_id=f"INC-{uuid.uuid4().hex[:8].upper()}",
                pipeline_id="band_reported_pipeline",
                pipeline_name="Band Reported Pipeline",
                pipeline_type="ETL",
                title=f"Band Incident from {sender}: {cleaned_msg[:70]}",
                description=f"Submitted via Band room '{room_id}' by {sender}",
                error_message=cleaned_msg,
                log_content=cleaned_msg,
                environment="development",
                observations=f"Reported in Band room {room_id} by {sender}",
                is_simulated=False,
                content_hash=compute_incident_hash("band_reported_pipeline", cleaned_msg, cleaned_msg),
            )
            db.add(incident)
            db.commit()
            db.refresh(incident)

        incident, rec = self.agent.investigate_and_recommend(incident, memory_mode="ON")
        db.add(rec)
        db.commit()
        db.refresh(rec)

        evidence_str = (
            f" | Recalled Hindsight incidents: {', '.join(rec.evidence_references)}"
            if rec.memory_retrieved and rec.evidence_references
            else (" | Hindsight unavailable: " + rec.memory_error if rec.memory_error else " | No prior matching incidents found in Hindsight.")
        )
        failed_str = (
            f"\nPrior failed attempts to avoid: {'; '.join(f['action'] for f in rec.prior_failed_attempts)}"
            if rec.prior_failed_attempts
            else ""
        )
        reply = (
            f"[PipelineMind] Incident {incident.incident_id} classified as {incident.failure_category} "
            f"(confidence: {rec.confidence}){evidence_str}\n"
            f"Recommended action ({rec.recommendation_id}): {rec.action}\n"
            f"Reason: {rec.reason}"
            f"{failed_str}\n"
            f"Human approval required: YES. Reply with '{rec.recommendation_id} ACCEPT' or 'CORRECTION: <details>' to update memory."
        )
        delivery = self.post_to_band_room(room_id, reply)
        return {
            "action": "investigated",
            "incident_id": incident.incident_id,
            "recommendation_id": rec.recommendation_id,
            "failure_category": incident.failure_category,
            "memory_retrieved": rec.memory_retrieved,
            "evidence_references": rec.evidence_references,
            "reply_text": reply,
            "band_delivery": delivery,
        }
