"""AI Troubleshooting Agent orchestrating log analysis, Hindsight recall, and recommendations."""

import json
import uuid
from typing import Any, Dict, List, Optional, Tuple

from app.agent.llm_adapter import LLMAdapter
from app.core.config import Settings, get_settings
from app.db.models import Incident, Recommendation
from app.memory.hindsight_adapter import HindsightMemoryAdapter, RecalledMemoryItem
from app.services.classifier import classify_incident
from app.services.log_parser import parse_pipeline_log


def _parse_json_list(raw: Any) -> List[str]:
    if isinstance(raw, list):
        return [str(x) for x in raw]
    if isinstance(raw, str) and raw.strip():
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                return [str(x) for x in parsed]
        except json.JSONDecodeError:
            return [raw]
    return []


def _extract_historical_insights(
    memories: List[RecalledMemoryItem],
) -> Tuple[List[str], List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Convert raw Hindsight RecallResult items into structured historical incidents,
    prior failed attempts, and prior verified fixes without fabricating data.
    """
    evidence_ids: List[str] = []
    historical_incidents: List[Dict[str, Any]] = []
    prior_failed: List[Dict[str, Any]] = []
    prior_fixes: List[Dict[str, Any]] = []

    for mem in memories:
        meta = mem.metadata or {}
        inc_id = meta.get("incident_id") or (
            mem.document_id.split("-")[0] if mem.document_id and mem.document_id.startswith("INC-") else mem.memory_id
        )
        if inc_id and inc_id not in evidence_ids:
            evidence_ids.append(inc_id)

        historical_incidents.append(
            {
                "incident_id": inc_id,
                "pipeline_name": meta.get("pipeline_name", "Historical Pipeline"),
                "failure_category": meta.get("failure_category", "UNKNOWN"),
                "root_cause": meta.get("root_cause", ""),
                "memory_type": mem.memory_type,
                "relevance_score": mem.score,
                "excerpt": mem.text[:500],
                "document_id": mem.document_id,
            }
        )

        # Extract failed attempts from metadata or narrative text
        failed_list = _parse_json_list(meta.get("failed_attempts_json"))
        if not failed_list and "FAILED" in mem.text.upper():
            for line in mem.text.splitlines():
                if "FAILED:" in line or "Result: FAILED" in line:
                    failed_list.append(line.strip())

        for action in failed_list:
            entry = {
                "incident_id": inc_id,
                "pipeline_name": meta.get("pipeline_name", "Historical Pipeline"),
                "action": action,
                "outcome": "FAILED",
            }
            if entry not in prior_failed:
                prior_failed.append(entry)

        # Extract verified/successful fixes
        fix_list = _parse_json_list(meta.get("successful_fixes_json"))
        if not fix_list and ("SUCCESS" in mem.text or "ENGINEER_VERIFIED" in mem.text):
            for line in mem.text.splitlines():
                if "Fix:" in line or "SUCCESS:" in line:
                    fix_list.append(line.strip())

        for fix in fix_list:
            entry = {
                "incident_id": inc_id,
                "pipeline_name": meta.get("pipeline_name", "Historical Pipeline"),
                "fix": fix,
                "verification_status": "VERIFIED" if "VERIFIED" in fix or meta.get("status") == "RESOLVED" else "RECORDED",
            }
            if entry not in prior_fixes:
                prior_fixes.append(entry)

    return evidence_ids, historical_incidents, prior_failed, prior_fixes


class TroubleshootingAgent:
    """
    Coordinates log parsing, classification, Hindsight recall/reflection,
    changed-condition detection, and evidence-backed recommendation synthesis.
    """

    def __init__(
        self,
        hindsight: Optional[HindsightMemoryAdapter] = None,
        llm: Optional[LLMAdapter] = None,
        settings: Optional[Settings] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.hindsight = hindsight or HindsightMemoryAdapter(settings=self.settings)
        self.llm = llm or LLMAdapter(settings=self.settings)

    def _detect_changed_conditions(
        self,
        incident: Incident,
        parsed: Dict[str, Any],
        prior_fixes: List[Dict[str, Any]],
    ) -> Tuple[bool, str]:
        """Detect when current evidence contradicts a recalled historical fix."""
        combined = f"{incident.error_message}\n{incident.log_content}\n{incident.observations}".lower()
        contradiction_markers = (
            "contract change",
            "api v2",
            "nested",
            "mapping already includes",
            "already mapped",
            "customer.contact.email",
        )
        hits = [m for m in contradiction_markers if m in combined]
        if hits and prior_fixes:
            return (
                True,
                "Changed conditions detected compared to prior incident(s): "
                f"current logs contain {', '.join(hits)}. "
                "A simple column-rename mapping fix from prior incidents may NOT apply blindly; "
                "investigate the upstream payload/contract structure first.",
            )
        return False, ""

    def _heuristic_recommendation(
        self,
        *,
        incident: Incident,
        parsed: Dict[str, Any],
        category: str,
        memory_mode: str,
        evidence_ids: List[str],
        historical_incidents: List[Dict[str, Any]],
        prior_failed: List[Dict[str, Any]],
        prior_fixes: List[Dict[str, Any]],
        changed_condition: bool,
        changed_notes: str,
        memory_error: Optional[str],
        llm_error: Optional[str],
    ) -> Dict[str, Any]:
        """Deterministic evidence-backed recommendation when LLM is unavailable."""
        expected_col = parsed.get("expected_column")
        actual_col = parsed.get("actual_column")

        if category == "UNKNOWN":
            action = "Collect full execution logs, task trace, and source/target configuration before taking remediation action."
            reason = (
                "Current evidence is insufficient to determine a specific root cause. "
                "Per safety policy, PipelineMind will not fabricate a fix."
            )
            verification_steps = [
                "Attach complete pipeline execution logs with timestamps and stack trace.",
                "Re-run incident classification after adding diagnostic context.",
            ]
            confidence = "LOW"
            conf_expl = "Insufficient log evidence to establish root cause."
        elif changed_condition:
            action = "Inspect upstream API v2 payload contract and update the staging JSON flattener before modifying column mappings."
            reason = (
                f"Current logs show upstream contract/nested payload changes ({changed_notes}). "
                f"Although prior incident(s) ({', '.join(evidence_ids)}) were resolved via column mapping, "
                "current evidence indicates the mapping is already present and the upstream contract changed."
            )
            verification_steps = [
                "Inspect a sample payload from the upstream API v2 source.",
                "Verify nested field path (e.g., customer.contact.email) in staging parser.",
                "Run dbt/pipeline dry-run with human approval and verify zero missing-column errors.",
            ]
            confidence = "MEDIUM"
            conf_expl = "Moderate confidence due to changed upstream conditions conflicting with prior simple mapping fixes."
        elif category == "SCHEMA_MISMATCH":
            if memory_mode == "ON" and historical_incidents:
                failed_actions_str = "; ".join(f["action"] for f in prior_failed) or "None recorded"
                fixes_str = "; ".join(f["fix"] for f in prior_fixes) or "Inspect and align field mapping"
                col_hint = (
                    f" (align '{expected_col}' to '{actual_col}')"
                    if expected_col and actual_col
                    else (f" for column '{expected_col}'" if expected_col else "")
                )
                action = (
                    f"Inspect source schema and update the source-to-target column mapping{col_hint} "
                    "BEFORE attempting a pipeline restart."
                )
                reason = (
                    f"Hindsight recalled {len(historical_incidents)} similar historical incident(s) "
                    f"({', '.join(evidence_ids)}). Previous failed attempt(s): [{failed_actions_str}]. "
                    f"Previous verified resolution(s): [{fixes_str}]. "
                    "Because restarting did not resolve a schema mismatch in prior experience, "
                    "inspect the source schema and mapping first."
                )
                confidence = "HIGH" if prior_fixes else "MEDIUM"
                conf_expl = (
                    f"Backed by current log evidence ({parsed.get('error_type') or 'schema error'}) "
                    f"AND Hindsight historical incident(s) {', '.join(evidence_ids)}."
                )
            else:
                col_hint = (
                    f" (expected '{expected_col}', observed '{actual_col}')"
                    if expected_col and actual_col
                    else ""
                )
                action = (
                    f"Check whether this failure is transient or inspect source schema and column mappings{col_hint}."
                )
                reason = (
                    f"Current logs indicate a schema/column mismatch{col_hint}. "
                    + (
                        "Memory OFF mode is active: no historical troubleshooting experiences or prior failed attempts were consulted."
                        if memory_mode == "OFF"
                        else "No matching historical incidents were returned by Hindsight."
                    )
                )
                confidence = "MEDIUM"
                conf_expl = "Based solely on current log evidence without supporting historical outcomes."
            verification_steps = [
                "Inspect source table columns and compare against pipeline source-to-target mapping.",
                "Obtain engineer approval before applying mapping update.",
                "Re-run pipeline and confirm row counts and zero schema errors.",
            ]
        elif category == "MISSING_DATA":
            action = "Verify upstream partition readiness and extraction time window before triggering a backfill."
            reason = "Current logs show 0 rows or missing partition data; restarting without checking upstream availability risks repeating an empty run."
            if prior_failed:
                reason += f" Prior failed attempts in Hindsight: {'; '.join(f['action'] for f in prior_failed)}."
            verification_steps = [
                "Check upstream source partition timestamp and arrival SLA.",
                "Adjust extraction window or trigger backfill after engineer approval.",
                "Verify extracted row count meets expected threshold.",
            ]
            confidence = "HIGH" if (memory_mode == "ON" and prior_fixes) else "MEDIUM"
            conf_expl = "Supported by row-count validation error in logs" + (
                f" and recalled incidents {', '.join(evidence_ids)}." if evidence_ids else "."
            )
        elif category == "API_FAILURE":
            action = "Reduce worker concurrency and enable exponential backoff honoring Retry-After headers (avoid immediate blind retries)."
            reason = "Logs indicate HTTP 429 rate limiting from the upstream API; immediate retries will continue hitting rate limits."
            if prior_failed:
                reason += f" Prior failed attempts in Hindsight: {'; '.join(f['action'] for f in prior_failed)}."
            verification_steps = [
                "Check vendor API quota and Retry-After header values.",
                "Apply bounded concurrency and exponential backoff with engineer approval.",
                "Verify ingestion completes without HTTP 429 responses.",
            ]
            confidence = "HIGH" if (memory_mode == "ON" and prior_fixes) else "MEDIUM"
            conf_expl = "Supported by HTTP 429 evidence in logs" + (
                f" and recalled incidents {', '.join(evidence_ids)}." if evidence_ids else "."
            )
        elif category == "DATABASE_CONNECTION":
            action = "Verify target/source database host reachability, connection pool limits, and non-secret connection parameters."
            reason = "Logs show database connection refusal or timeout."
            verification_steps = [
                "Check database service health and network security group / port reachability.",
                "Inspect connection pool exhaustion metrics.",
                "Re-test connection after engineer approval.",
            ]
            confidence = "MEDIUM"
            conf_expl = "Supported by database connection error patterns in logs."
        else:
            action = f"Inspect task '{parsed.get('task_name') or 'failing stage'}' logs and validate input data contract."
            reason = f"Logs indicate {category.replace('_', ' ').lower()}."
            verification_steps = [
                "Review full error stack trace and recent pipeline code/config changes.",
                "Validate sample input rows before re-running.",
            ]
            confidence = "LOW" if category == "UNKNOWN" else "MEDIUM"
            conf_expl = "Derived from current log pattern analysis."

        limit_parts: List[str] = []
        if memory_mode == "OFF":
            limit_parts.append("Memory OFF: Hindsight historical recall was disabled for this run.")
        elif memory_error:
            limit_parts.append(f"Hindsight unavailable ({memory_error}); recommendation could not use historical memory.")
        elif not historical_incidents:
            limit_parts.append("No relevant historical incidents were found in Hindsight.")

        if llm_error:
            limit_parts.append(
                f"LLM provider unavailable ({llm_error}); generated via deterministic evidence engine."
            )

        return {
            "investigation_summary": (
                f"Pipeline '{incident.pipeline_name}' failed with category {category}. "
                f"Error: {incident.error_message}"
            ),
            "recommended_action": action,
            "reason": reason,
            "risk_or_caution": (
                "Do not execute automatic schema, SQL, or production pipeline changes. "
                "Human engineer approval is required before applying any fix."
            ),
            "verification_steps": verification_steps,
            "limitations": " ".join(limit_parts) if limit_parts else "Verify root cause on staging/simulated environment before closing incident.",
            "confidence": confidence,
            "confidence_explanation": conf_expl,
            "changed_condition_detected": changed_condition,
            "changed_condition_notes": changed_notes,
        }

    def investigate_and_recommend(
        self,
        incident: Incident,
        *,
        memory_mode: str = "ON",
    ) -> Tuple[Incident, Recommendation]:
        """
        Execute full investigation workflow:
        1. Parse logs & classify failure (updating incident record).
        2. If memory_mode == 'ON', query Hindsight recall + reflect.
        3. Compare current vs historical evidence & check changed conditions.
        4. Generate recommendation via LLM (if configured) or deterministic evidence fallback.
        """
        parsed = parse_pipeline_log(
            incident.log_content,
            fallback_error_message=incident.error_message,
            fallback_pipeline_name=incident.pipeline_name,
        )
        classification = classify_incident(
            incident.error_message,
            incident.log_content,
            parsed_metadata=parsed,
        )

        incident.parsed_metadata = {k: v for k, v in parsed.items() if k != "cleaned_log"}
        incident.failure_category = classification.category
        incident.classification_confidence = classification.confidence
        incident.classification_explanation = classification.explanation
        if incident.status == "OPEN":
            incident.status = "INVESTIGATING"

        supporting_log_evidence = list(parsed.get("key_log_lines") or [])
        if not supporting_log_evidence and incident.error_message:
            supporting_log_evidence = [incident.error_message]

        evidence_ids: List[str] = []
        historical_incidents: List[Dict[str, Any]] = []
        prior_failed: List[Dict[str, Any]] = []
        prior_fixes: List[Dict[str, Any]] = []
        reflection_summary: Optional[str] = None
        memory_retrieved = False
        memory_error: Optional[str] = None

        if memory_mode == "ON":
            query = (
                f"Pipeline failure category: {classification.category}. "
                f"Pipeline: {incident.pipeline_name} ({incident.pipeline_type}). "
                f"Error: {incident.error_message}. "
                f"Columns: {', '.join(parsed.get('columns_mentioned') or [])}."
            )
            recall_pkg = self.hindsight.recall_relevant_experiences(
                query=query,
                include_reflection=True,
                reflection_context=f"Investigating {incident.incident_id} ({incident.pipeline_name})",
            )
            if recall_pkg.success:
                if recall_pkg.memories:
                    memory_retrieved = True
                    evidence_ids, historical_incidents, prior_failed, prior_fixes = _extract_historical_insights(
                        recall_pkg.memories
                    )
                    reflection_summary = recall_pkg.reflection_summary
            else:
                memory_error = recall_pkg.error

        changed_condition, changed_notes = self._detect_changed_conditions(incident, parsed, prior_fixes)

        llm_result = self.llm.generate_troubleshooting_analysis(
            pipeline_name=incident.pipeline_name,
            pipeline_type=incident.pipeline_type,
            environment=incident.environment,
            failure_category=classification.category,
            error_message=incident.error_message,
            log_content=incident.log_content,
            observations=incident.observations,
            memory_mode=memory_mode,
            recalled_memories=historical_incidents,
            reflection_summary=reflection_summary,
        )

        if llm_result.success and isinstance(llm_result.content, dict):
            payload = llm_result.content
            analysis_source = "llm+hindsight" if memory_retrieved else "llm"
            # Preserve deterministic changed-condition guard if LLM missed it
            if changed_condition and not payload.get("changed_condition_detected"):
                payload["changed_condition_detected"] = True
                payload["changed_condition_notes"] = changed_notes
        else:
            if not self.settings.llm_allow_heuristic_fallback:
                raise RuntimeError(llm_result.error or "LLM provider unavailable and fallback is disabled.")
            payload = self._heuristic_recommendation(
                incident=incident,
                parsed=parsed,
                category=classification.category,
                memory_mode=memory_mode,
                evidence_ids=evidence_ids,
                historical_incidents=historical_incidents,
                prior_failed=prior_failed,
                prior_fixes=prior_fixes,
                changed_condition=changed_condition,
                changed_notes=changed_notes,
                memory_error=memory_error,
                llm_error=llm_result.error,
            )
            analysis_source = "heuristic+hindsight" if memory_retrieved else "heuristic"

        incident.investigation_summary = str(payload.get("investigation_summary") or classification.explanation)

        rec = Recommendation(
            recommendation_id=f"REC-{uuid.uuid4().hex[:8].upper()}",
            incident_id=incident.incident_id,
            action=str(payload.get("recommended_action") or "Inspect pipeline logs and configuration."),
            reason=str(payload.get("reason") or classification.explanation),
            supporting_log_evidence=supporting_log_evidence,
            evidence_references=evidence_ids,
            historical_incidents=historical_incidents,
            prior_failed_attempts=prior_failed,
            prior_successful_fixes=prior_fixes,
            risk_or_caution=str(
                payload.get("risk_or_caution")
                or "Require explicit human approval before making pipeline or schema changes."
            ),
            verification_steps=list(payload.get("verification_steps") or ["Confirm pipeline execution succeeds on validation run."]),
            limitations=str(payload.get("limitations") or ""),
            confidence=str(payload.get("confidence") or "MEDIUM").upper()
            if str(payload.get("confidence") or "MEDIUM").upper() in ("LOW", "MEDIUM", "HIGH")
            else "MEDIUM",
            confidence_explanation=str(payload.get("confidence_explanation") or classification.explanation),
            changed_condition_detected=bool(payload.get("changed_condition_detected", False)),
            changed_condition_notes=str(payload.get("changed_condition_notes") or ""),
            memory_mode=memory_mode,
            memory_retrieved=memory_retrieved,
            memory_error=memory_error,
            analysis_source=analysis_source,
            requires_human_approval=True,
        )
        return incident, rec
