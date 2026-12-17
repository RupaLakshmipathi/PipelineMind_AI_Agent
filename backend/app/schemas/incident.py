"""Pydantic v2 API request and response schemas, separated from ORM models."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

FAILURE_CATEGORIES = (
    "SCHEMA_MISMATCH",
    "MISSING_DATA",
    "DATABASE_CONNECTION",
    "API_FAILURE",
    "TRANSFORMATION_ERROR",
    "PERMISSION_ERROR",
    "DEPENDENCY_FAILURE",
    "UNKNOWN",
)

FailureCategoryType = Literal[
    "SCHEMA_MISMATCH",
    "MISSING_DATA",
    "DATABASE_CONNECTION",
    "API_FAILURE",
    "TRANSFORMATION_ERROR",
    "PERMISSION_ERROR",
    "DEPENDENCY_FAILURE",
    "UNKNOWN",
]

IncidentStatusType = Literal["OPEN", "INVESTIGATING", "RESOLVED"]
AttemptResultType = Literal["SUCCESS", "FAILED", "PARTIAL", "INCONCLUSIVE"]
VerificationStatusType = Literal["UNVERIFIED", "ENGINEER_VERIFIED", "TEST_VERIFIED"]
ResolutionOutcomeType = Literal["SUCCESS", "PARTIAL", "FAILED"]
ConfidenceType = Literal["LOW", "MEDIUM", "HIGH"]
MemoryModeType = Literal["ON", "OFF"]
FeedbackType = Literal["ACCEPT", "REJECT", "CORRECTION", "NEEDS_MORE_EVIDENCE"]
FeedbackOutcomeType = Literal["SUCCESS", "FAILED", "PARTIAL", "PENDING_VERIFICATION"]


class IncidentCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    pipeline_name: str = Field(..., min_length=1, max_length=255)
    pipeline_id: Optional[str] = Field(default=None, max_length=128)
    pipeline_type: str = Field(default="ETL", max_length=64)
    description: str = Field(default="")
    error_message: str = Field(..., min_length=2)
    log_content: str = Field(default="")
    environment: str = Field(default="development", max_length=64)
    source_system: Optional[str] = Field(default=None, max_length=128)
    destination_system: Optional[str] = Field(default=None, max_length=128)
    execution_timestamp: Optional[datetime] = None
    observations: str = Field(default="")
    is_simulated: bool = Field(default=False)
    scenario_id: Optional[str] = Field(default=None, max_length=64)

    @field_validator("title", "pipeline_name", "error_message")
    @classmethod
    def strip_required(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class AnalyzeRequest(BaseModel):
    memory_mode: MemoryModeType = "ON"


class AttemptCreate(BaseModel):
    action: str = Field(..., min_length=2, max_length=500)
    reason: str = Field(default="")
    conditions: str = Field(default="")
    result: AttemptResultType
    notes: str = Field(default="")
    retain_to_memory: bool = Field(default=True)


class ResolutionCreate(BaseModel):
    root_cause: str = Field(..., min_length=2)
    fix_description: str = Field(..., min_length=2)
    verification_status: VerificationStatusType = "ENGINEER_VERIFIED"
    outcome: ResolutionOutcomeType = "SUCCESS"
    supporting_notes: str = Field(default="")
    conditions: str = Field(default="")
    retain_to_memory: bool = Field(default=True)


class FeedbackCreate(BaseModel):
    feedback_type: FeedbackType
    correction: str = Field(default="")
    outcome: FeedbackOutcomeType = "PENDING_VERIFICATION"
    notes: str = Field(default="")
    source: Literal["web_ui", "band", "api"] = "web_ui"
    retain_to_memory: bool = Field(default=True)


class AttemptResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    attempt_id: str
    incident_id: str
    action: str
    reason: str
    conditions: str
    result: AttemptResultType
    notes: str
    retained_in_hindsight: bool
    created_at: datetime


class ResolutionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    resolution_id: str
    incident_id: str
    root_cause: str
    fix_description: str
    verification_status: VerificationStatusType
    outcome: ResolutionOutcomeType
    supporting_notes: str
    conditions: str
    retained_in_hindsight: bool
    created_at: datetime


class FeedbackResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    feedback_id: str
    recommendation_id: str
    incident_id: str
    feedback_type: FeedbackType
    original_recommendation: str
    correction: str
    outcome: FeedbackOutcomeType
    notes: str
    retained_in_hindsight: bool
    source: str
    created_at: datetime


class RecommendationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    recommendation_id: str
    incident_id: str
    action: str
    reason: str
    supporting_log_evidence: List[str]
    evidence_references: List[str]
    historical_incidents: List[Dict[str, Any]]
    prior_failed_attempts: List[Dict[str, Any]]
    prior_successful_fixes: List[Dict[str, Any]]
    risk_or_caution: str
    verification_steps: List[str]
    limitations: str
    confidence: ConfidenceType
    confidence_explanation: str
    changed_condition_detected: bool
    changed_condition_notes: str
    memory_mode: MemoryModeType
    memory_retrieved: bool
    memory_error: Optional[str] = None
    analysis_source: str
    requires_human_approval: bool
    created_at: datetime


class MemoryRetentionLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    retention_id: str
    incident_id: str
    bank_id: str
    document_id: str
    event_type: str
    status: str
    summary: str
    error_message: Optional[str] = None
    created_at: datetime


class IncidentSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    incident_id: str
    pipeline_id: str
    pipeline_name: str
    pipeline_type: str
    title: str
    failure_category: str
    classification_confidence: str
    error_message: str
    environment: str
    status: IncidentStatusType
    root_cause: Optional[str] = None
    is_simulated: bool
    scenario_id: Optional[str] = None
    memory_retained: bool
    created_at: datetime
    updated_at: datetime


class IncidentDetailResponse(IncidentSummaryResponse):
    description: str
    classification_explanation: str
    log_content: str
    log_filename: Optional[str] = None
    parsed_metadata: Dict[str, Any]
    source_system: Optional[str] = None
    destination_system: Optional[str] = None
    execution_timestamp: Optional[datetime] = None
    observations: str
    investigation_summary: str
    hindsight_document_ids: List[str]
    attempts: List[AttemptResponse] = []
    resolutions: List[ResolutionResponse] = []
    recommendations: List[RecommendationResponse] = []
    feedbacks: List[FeedbackResponse] = []
    retention_logs: List[MemoryRetentionLogResponse] = []


class EvaluateRequest(BaseModel):
    incident_id: str


class EvaluationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    evaluation_id: str
    incident_id: str
    memory_off_recommendation_id: Optional[str] = None
    memory_on_recommendation_id: Optional[str] = None
    memory_off: Optional[RecommendationResponse] = None
    memory_on: Optional[RecommendationResponse] = None
    comparison_summary: Dict[str, Any]
    metrics: Dict[str, Any]
    is_simulated: bool
    created_at: datetime


class BandMessageRequest(BaseModel):
    room_id: str = Field(default="default-room")
    sender: str = Field(default="engineer")
    message: str = Field(..., min_length=1)
    incident_id: Optional[str] = None
    recommendation_id: Optional[str] = None


class SimulationActionRequest(BaseModel):
    action_id: str
    human_approved: bool = False
    notes: str = Field(default="")
