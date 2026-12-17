"""SQLAlchemy ORM models for structured incident, troubleshooting, and simulation records."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Incident(Base):
    """Authoritative incident record stored in the relational database."""

    __tablename__ = "incidents"

    incident_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    pipeline_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    pipeline_name: Mapped[str] = mapped_column(String(255), nullable=False)
    pipeline_type: Mapped[str] = mapped_column(String(64), default="ETL", nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    failure_category: Mapped[str] = mapped_column(String(64), default="UNKNOWN", index=True, nullable=False)
    classification_confidence: Mapped[str] = mapped_column(String(16), default="LOW", nullable=False)
    classification_explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    error_message: Mapped[str] = mapped_column(Text, nullable=False)
    log_content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    log_filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    parsed_metadata: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    environment: Mapped[str] = mapped_column(String(64), default="development", nullable=False)
    source_system: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    destination_system: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    execution_timestamp: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    observations: Mapped[str] = mapped_column(Text, default="", nullable=False)
    investigation_summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="OPEN", index=True, nullable=False)
    root_cause: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    scenario_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    memory_retained: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    hindsight_document_ids: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    content_hash: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    attempts: Mapped[List["TroubleshootingAttempt"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="TroubleshootingAttempt.created_at.asc()",
    )
    resolutions: Mapped[List["Resolution"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="Resolution.created_at.desc()",
    )
    recommendations: Mapped[List["Recommendation"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="Recommendation.created_at.desc()",
    )
    feedbacks: Mapped[List["Feedback"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="Feedback.created_at.desc()",
    )
    retention_logs: Mapped[List["MemoryRetentionLog"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="MemoryRetentionLog.created_at.desc()",
    )


class TroubleshootingAttempt(Base):
    """Structured record of an engineer's attempted diagnostic or fix action."""

    __tablename__ = "troubleshooting_attempts"

    attempt_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("incidents.incident_id", ondelete="CASCADE"), index=True, nullable=False
    )
    action: Mapped[str] = mapped_column(Text, nullable=False)
    reason: Mapped[str] = mapped_column(Text, default="", nullable=False)
    conditions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    result: Mapped[str] = mapped_column(String(32), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    retained_in_hindsight: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident: Mapped["Incident"] = relationship(back_populates="attempts")


class Resolution(Base):
    """Structured resolution record linked to an incident."""

    __tablename__ = "resolutions"

    resolution_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("incidents.incident_id", ondelete="CASCADE"), index=True, nullable=False
    )
    root_cause: Mapped[str] = mapped_column(Text, nullable=False)
    fix_description: Mapped[str] = mapped_column(Text, nullable=False)
    verification_status: Mapped[str] = mapped_column(String(32), default="UNVERIFIED", nullable=False)
    outcome: Mapped[str] = mapped_column(String(32), default="SUCCESS", nullable=False)
    supporting_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    conditions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    retained_in_hindsight: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident: Mapped["Incident"] = relationship(back_populates="resolutions")


class Recommendation(Base):
    """AI troubleshooting recommendation record."""

    __tablename__ = "recommendations"

    recommendation_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("incidents.incident_id", ondelete="CASCADE"), index=True, nullable=False
    )
    action: Mapped[str] = mapped_column(Text, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    supporting_log_evidence: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    evidence_references: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    historical_incidents: Mapped[List[Dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    prior_failed_attempts: Mapped[List[Dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    prior_successful_fixes: Mapped[List[Dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    risk_or_caution: Mapped[str] = mapped_column(Text, default="", nullable=False)
    verification_steps: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    limitations: Mapped[str] = mapped_column(Text, default="", nullable=False)
    confidence: Mapped[str] = mapped_column(String(16), default="LOW", nullable=False)
    confidence_explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    changed_condition_detected: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    changed_condition_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    memory_mode: Mapped[str] = mapped_column(String(8), default="ON", nullable=False)
    memory_retrieved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    memory_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    analysis_source: Mapped[str] = mapped_column(String(32), default="heuristic", nullable=False)
    requires_human_approval: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident: Mapped["Incident"] = relationship(back_populates="recommendations")
    feedbacks: Mapped[List["Feedback"]] = relationship(
        back_populates="recommendation",
        cascade="all, delete-orphan",
        order_by="Feedback.created_at.desc()",
    )


class Feedback(Base):
    """Engineer feedback and corrections on recommendations (BR-08 preserves original recommendation)."""

    __tablename__ = "feedbacks"

    feedback_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    recommendation_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("recommendations.recommendation_id", ondelete="CASCADE"), index=True, nullable=False
    )
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("incidents.incident_id", ondelete="CASCADE"), index=True, nullable=False
    )
    feedback_type: Mapped[str] = mapped_column(String(32), nullable=False)
    original_recommendation: Mapped[str] = mapped_column(Text, nullable=False)
    correction: Mapped[str] = mapped_column(Text, default="", nullable=False)
    outcome: Mapped[str] = mapped_column(String(32), default="PENDING_VERIFICATION", nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    retained_in_hindsight: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    source: Mapped[str] = mapped_column(String(32), default="web_ui", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    recommendation: Mapped["Recommendation"] = relationship(back_populates="feedbacks")
    incident: Mapped["Incident"] = relationship(back_populates="feedbacks")


class MemoryRetentionLog(Base):
    """Audit trail for Hindsight memory retention calls."""

    __tablename__ = "memory_retention_logs"

    retention_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("incidents.incident_id", ondelete="CASCADE"), index=True, nullable=False
    )
    bank_id: Mapped[str] = mapped_column(String(128), nullable=False)
    document_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident: Mapped["Incident"] = relationship(back_populates="retention_logs")


class EvaluationRun(Base):
    """Memory OFF vs Memory ON comparison evaluation record."""

    __tablename__ = "evaluation_runs"

    evaluation_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("incidents.incident_id", ondelete="CASCADE"), index=True, nullable=False
    )
    memory_off_recommendation_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    memory_on_recommendation_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    comparison_summary: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    metrics: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class SimulatedPipeline(Base):
    """Simulated ETL/ELT pipeline state for reproducible troubleshooting demonstrations."""

    __tablename__ = "simulated_pipelines"

    pipeline_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    pipeline_name: Mapped[str] = mapped_column(String(255), nullable=False)
    pipeline_type: Mapped[str] = mapped_column(String(64), default="ETL", nullable=False)
    environment: Mapped[str] = mapped_column(String(64), default="development", nullable=False)
    source_system: Mapped[str] = mapped_column(String(128), nullable=False)
    destination_system: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="HEALTHY", nullable=False)
    config_state: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    total_runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    successful_runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_run_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class SimulatedPipelineRun(Base):
    """Execution history for simulated pipelines."""

    __tablename__ = "simulated_pipeline_runs"

    run_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    pipeline_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("simulated_pipelines.pipeline_id", ondelete="CASCADE"), index=True, nullable=False
    )
    scenario_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False)  # SUCCESS | FAILED
    log_output: Mapped[str] = mapped_column(Text, default="", nullable=False)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    incident_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    finished_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
