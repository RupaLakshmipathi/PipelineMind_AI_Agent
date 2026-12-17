"""Real Hindsight SDK adapter for retaining, recalling, and reflecting on incident experiences."""

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

from hindsight_client import Hindsight

from app.core.config import Settings, get_settings
from app.core.logging import redact_secrets

logger = logging.getLogger(__name__)


@dataclass
class HindsightHealthStatus:
    available: bool
    base_url: str
    bank_id: str
    version: Optional[str] = None
    error: Optional[str] = None


@dataclass
class RetentionResult:
    success: bool
    bank_id: str
    document_id: str
    items_count: int = 0
    operation_id: Optional[str] = None
    error: Optional[str] = None


@dataclass
class RecalledMemoryItem:
    memory_id: str
    text: str
    memory_type: str
    document_id: Optional[str] = None
    context: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)
    tags: List[str] = field(default_factory=list)
    score: Optional[float] = None
    occurred_start: Optional[str] = None


@dataclass
class RecallPackage:
    success: bool
    memories: List[RecalledMemoryItem] = field(default_factory=list)
    reflection_summary: Optional[str] = None
    error: Optional[str] = None


class HindsightMemoryAdapter:
    """
    Isolated adapter around the official hindsight-client SDK (v1.3.x).
    Never fakes retention or recall when the Hindsight service is unavailable.
    """

    def __init__(
        self,
        settings: Optional[Settings] = None,
        client_factory: Optional[Callable[[], Any]] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._client_factory = client_factory
        self._bank_initialized = False

    def _build_client(self) -> Any:
        if self._client_factory is not None:
            return self._client_factory()
        api_key = self.settings.hindsight_api_key.strip() or None
        return Hindsight(
            base_url=self.settings.hindsight_base_url.rstrip("/"),
            api_key=api_key,
            timeout=self.settings.hindsight_timeout_seconds,
            max_attempts=2,
        )

    def _close_client(self, client: Any) -> None:
        if self._client_factory is None and client is not None and hasattr(client, "close"):
            try:
                client.close()
            except Exception:
                pass

    def health_check(self) -> HindsightHealthStatus:
        """Verify live connectivity to Hindsight service."""
        base_url = self.settings.hindsight_base_url.rstrip("/")
        bank_id = self.settings.hindsight_bank_id
        client = None
        try:
            client = self._build_client()
            ver = client.get_version()
            version_str = getattr(ver, "api_version", None) or getattr(ver, "version", None) or str(ver)
            return HindsightHealthStatus(
                available=True,
                base_url=base_url,
                bank_id=bank_id,
                version=version_str,
            )
        except Exception as exc:
            err_msg = redact_secrets(str(exc), [self.settings.hindsight_api_key])
            logger.warning("Hindsight health check failed: %s", err_msg)
            return HindsightHealthStatus(
                available=False,
                base_url=base_url,
                bank_id=bank_id,
                error=err_msg,
            )
        finally:
            self._close_client(client)

    def ensure_bank(self, client: Any) -> None:
        """Ensure the PipelineMind incident memory bank exists with appropriate mission."""
        if self._bank_initialized:
            return
        try:
            client.create_bank(
                bank_id=self.settings.hindsight_bank_id,
                name="PipelineMind Incident Memory",
                mission=(
                    "Preserve ETL/ELT pipeline incident troubleshooting experiences, "
                    "including symptoms, root causes, failed diagnostic attempts, "
                    "verified resolutions, engineer corrections, and applicability conditions."
                ),
                reflect_mission=(
                    "Synthesize lessons from past pipeline incidents, clearly separating "
                    "failed troubleshooting attempts from engineer-verified resolutions "
                    "and noting changed upstream conditions."
                ),
                enable_observations=True,
            )
            self._bank_initialized = True
        except Exception as exc:
            # Some Hindsight setups auto-create banks on retain or disallow create_bank; log and continue to retain/recall
            logger.debug("create_bank note: %s", redact_secrets(str(exc)))

    @staticmethod
    def build_incident_experience_content(
        incident: Any,
        attempts: List[Any],
        resolutions: List[Any],
        feedbacks: List[Any],
    ) -> str:
        """Serialize full incident troubleshooting journey into a structured experience narrative."""
        parsed = getattr(incident, "parsed_metadata", None) or {}
        failed_attempts = [a for a in attempts if getattr(a, "result", "") == "FAILED"]
        successful_attempts = [a for a in attempts if getattr(a, "result", "") == "SUCCESS"]

        lines: List[str] = [
            f"Pipeline Incident Experience: {incident.incident_id}",
            f"Title: {incident.title}",
            f"Pipeline: {incident.pipeline_name} (pipeline_id={incident.pipeline_id}, type={incident.pipeline_type}, env={incident.environment})",
            f"Source System: {incident.source_system or 'unknown'} -> Destination System: {incident.destination_system or 'unknown'}",
            f"Failed Task: {parsed.get('task_name') or 'unspecified'}",
            f"Failure Category: {incident.failure_category}",
            f"Error Type: {parsed.get('error_type') or 'unspecified'}",
            f"Error Message: {incident.error_message}",
            f"Timestamp: {incident.created_at.isoformat() if getattr(incident, 'created_at', None) else datetime.now(timezone.utc).isoformat()}",
            f"Status: {incident.status}",
        ]

        if incident.root_cause:
            lines.append(f"Identified Root Cause: {incident.root_cause}")
        if incident.observations:
            lines.append(f"Engineer Observations: {incident.observations}")
        if parsed.get("expected_column") or parsed.get("actual_column"):
            lines.append(
                f"Schema Context: expected_column={parsed.get('expected_column')}, actual_column={parsed.get('actual_column')}"
            )

        if attempts:
            lines.append("Diagnostic & Troubleshooting Attempts:")
            for idx, att in enumerate(attempts, 1):
                lines.append(
                    f"  {idx}. Action: {att.action} | Result: {att.result} | "
                    f"Reason: {att.reason or 'n/a'} | Conditions: {att.conditions or 'n/a'} | Notes: {att.notes or 'n/a'}"
                )

        if failed_attempts:
            lines.append("FAILED ATTEMPTS (Do not blindly repeat under same conditions):")
            for fa in failed_attempts:
                lines.append(f"  - FAILED: {fa.action} ({fa.notes or fa.reason or 'did not resolve failure'})")

        if successful_attempts:
            lines.append("SUCCESSFUL ATTEMPTS:")
            for sa in successful_attempts:
                lines.append(f"  - SUCCESS: {sa.action} ({sa.notes or 'succeeded'})")

        if resolutions:
            lines.append("Recorded Resolutions:")
            for res in resolutions:
                lines.append(
                    f"  - Root Cause: {res.root_cause} | Fix: {res.fix_description} | "
                    f"Verification: {res.verification_status} | Outcome: {res.outcome} | "
                    f"Conditions: {res.conditions or 'standard'} | Notes: {res.supporting_notes or 'n/a'}"
                )

        if feedbacks:
            lines.append("Engineer Feedback & Corrections:")
            for fb in feedbacks:
                lines.append(
                    f"  - [{fb.feedback_type}] Original: {fb.original_recommendation} | "
                    f"Correction: {fb.correction or 'none'} | Outcome: {fb.outcome} | Notes: {fb.notes or 'n/a'}"
                )

        return "\n".join(lines)

    def retain_incident_experience(
        self,
        incident: Any,
        attempts: List[Any],
        resolutions: List[Any],
        feedbacks: List[Any],
        document_id: Optional[str] = None,
        event_type: str = "FULL_EXPERIENCE",
    ) -> RetentionResult:
        """Retain structured incident experience in Hindsight."""
        bank_id = self.settings.hindsight_bank_id
        doc_id = document_id or f"{incident.incident_id}-{event_type.lower()}"
        content = self.build_incident_experience_content(incident, attempts, resolutions, feedbacks)

        failed_actions = [a.action for a in attempts if getattr(a, "result", "") == "FAILED"]
        verified_fixes = [
            f"{r.fix_description} [{r.verification_status}]"
            for r in resolutions
            if getattr(r, "outcome", "") == "SUCCESS"
        ]
        metadata: Dict[str, str] = {
            "incident_id": str(incident.incident_id),
            "pipeline_id": str(incident.pipeline_id),
            "pipeline_name": str(incident.pipeline_name),
            "failure_category": str(incident.failure_category),
            "status": str(incident.status),
            "root_cause": str(incident.root_cause or (resolutions[0].root_cause if resolutions else "")),
            "failed_attempts_json": json.dumps(failed_actions),
            "successful_fixes_json": json.dumps(verified_fixes),
            "event_type": event_type,
        }
        tags = [
            f"incident:{incident.incident_id}",
            f"pipeline:{incident.pipeline_id}",
            f"category:{incident.failure_category}",
        ]

        client = None
        try:
            client = self._build_client()
            self.ensure_bank(client)
            resp = client.retain(
                bank_id=bank_id,
                content=content,
                timestamp=getattr(incident, "created_at", None) or datetime.now(timezone.utc),
                context=f"PipelineMind {incident.pipeline_name} ({incident.failure_category})",
                document_id=doc_id,
                metadata=metadata,
                tags=tags,
            )
            return RetentionResult(
                success=bool(getattr(resp, "success", True)),
                bank_id=getattr(resp, "bank_id", bank_id) or bank_id,
                document_id=doc_id,
                items_count=int(getattr(resp, "items_count", 1) or 1),
                operation_id=getattr(resp, "operation_id", None),
            )
        except Exception as exc:
            err_msg = redact_secrets(str(exc), [self.settings.hindsight_api_key])
            logger.error("Hindsight retain failed for %s: %s", incident.incident_id, err_msg)
            return RetentionResult(
                success=False,
                bank_id=bank_id,
                document_id=doc_id,
                error=err_msg,
            )
        finally:
            self._close_client(client)

    def recall_relevant_experiences(
        self,
        query: str,
        include_reflection: bool = True,
        reflection_context: Optional[str] = None,
    ) -> RecallPackage:
        """Query Hindsight for relevant historical incident experiences and optional reflection."""
        bank_id = self.settings.hindsight_bank_id
        client = None
        try:
            client = self._build_client()
            recall_resp = client.recall(
                bank_id=bank_id,
                query=query,
                budget="mid",
                max_tokens=3072,
                include_entities=True,
                include_chunks=False,
            )
            raw_results = getattr(recall_resp, "results", None) or []
            items: List[RecalledMemoryItem] = []
            for r in raw_results:
                scores = getattr(r, "scores", None)
                score_val: Optional[float] = None
                if isinstance(scores, dict) and scores:
                    numeric_scores = [v for v in scores.values() if isinstance(v, (int, float))]
                    if numeric_scores:
                        score_val = round(sum(numeric_scores) / len(numeric_scores), 4)
                items.append(
                    RecalledMemoryItem(
                        memory_id=str(getattr(r, "id", "")),
                        text=str(getattr(r, "text", "")),
                        memory_type=str(getattr(r, "type", "experience")),
                        document_id=getattr(r, "document_id", None),
                        context=getattr(r, "context", None),
                        metadata=dict(getattr(r, "metadata", None) or {}),
                        tags=list(getattr(r, "tags", None) or []),
                        score=score_val,
                        occurred_start=str(getattr(r, "occurred_start", "") or "") or None,
                    )
                )

            reflection_text: Optional[str] = None
            if include_reflection and items:
                try:
                    reflect_resp = client.reflect(
                        bank_id=bank_id,
                        query=query,
                        budget="low",
                        context=reflection_context,
                        include_facts=True,
                    )
                    reflection_text = getattr(reflect_resp, "text", None)
                except Exception as reflect_exc:
                    logger.warning(
                        "Hindsight reflect failed (non-fatal, recall succeeded): %s",
                        redact_secrets(str(reflect_exc), [self.settings.hindsight_api_key]),
                    )

            return RecallPackage(
                success=True,
                memories=items,
                reflection_summary=reflection_text,
            )
        except Exception as exc:
            err_msg = redact_secrets(str(exc), [self.settings.hindsight_api_key])
            logger.error("Hindsight recall failed: %s", err_msg)
            return RecallPackage(
                success=False,
                memories=[],
                error=err_msg,
            )
        finally:
            self._close_client(client)

    def reflect_on_incident_history(
        self,
        query: str,
        context: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Run Hindsight reflect() over accumulated incident memory."""
        bank_id = self.settings.hindsight_bank_id
        client = None
        try:
            client = self._build_client()
            resp = client.reflect(
                bank_id=bank_id,
                query=query,
                budget="low",
                context=context,
                include_facts=True,
            )
            return {
                "success": True,
                "text": getattr(resp, "text", ""),
                "based_on": getattr(resp, "based_on", None),
            }
        except Exception as exc:
            err_msg = redact_secrets(str(exc), [self.settings.hindsight_api_key])
            return {"success": False, "text": "", "error": err_msg}
        finally:
            self._close_client(client)

    def list_bank_memories(self, limit: int = 50) -> Dict[str, Any]:
        """Fetch stored memory units from Hindsight for Memory Insights UI."""
        bank_id = self.settings.hindsight_bank_id
        client = None
        try:
            client = self._build_client()
            resp = client.list_memories(bank_id=bank_id, limit=limit)
            items = getattr(resp, "items", None) or getattr(resp, "memories", None) or []
            serialized = []
            for m in items:
                serialized.append(
                    {
                        "id": str(getattr(m, "id", "")),
                        "text": str(getattr(m, "text", "")),
                        "type": str(getattr(m, "type", "experience")),
                        "document_id": getattr(m, "document_id", None),
                        "context": getattr(m, "context", None),
                        "metadata": dict(getattr(m, "metadata", None) or {}),
                        "tags": list(getattr(m, "tags", None) or []),
                    }
                )
            return {"success": True, "items": serialized, "total": len(serialized)}
        except Exception as exc:
            err_msg = redact_secrets(str(exc), [self.settings.hindsight_api_key])
            return {"success": False, "items": [], "total": 0, "error": err_msg}
        finally:
            self._close_client(client)
