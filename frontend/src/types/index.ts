export type FailureCategory =
  | 'SCHEMA_MISMATCH'
  | 'MISSING_DATA'
  | 'DATABASE_CONNECTION'
  | 'API_FAILURE'
  | 'TRANSFORMATION_ERROR'
  | 'PERMISSION_ERROR'
  | 'DEPENDENCY_FAILURE'
  | 'UNKNOWN';

export type IncidentStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED';
export type AttemptResult = 'SUCCESS' | 'FAILED' | 'PARTIAL' | 'INCONCLUSIVE';
export type VerificationStatus = 'UNVERIFIED' | 'ENGINEER_VERIFIED' | 'TEST_VERIFIED';
export type FeedbackType = 'ACCEPT' | 'REJECT' | 'CORRECTION' | 'NEEDS_MORE_EVIDENCE';
export type ConfidenceLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type MemoryMode = 'ON' | 'OFF';

export interface Attempt {
  attempt_id: string;
  incident_id: string;
  action: string;
  reason: string;
  conditions: string;
  result: AttemptResult;
  notes: string;
  retained_in_hindsight: boolean;
  created_at: string;
}

export interface Resolution {
  resolution_id: string;
  incident_id: string;
  root_cause: string;
  fix_description: string;
  verification_status: VerificationStatus;
  outcome: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  supporting_notes: string;
  conditions: string;
  retained_in_hindsight: boolean;
  created_at: string;
}

export interface Feedback {
  feedback_id: string;
  recommendation_id: string;
  incident_id: string;
  feedback_type: FeedbackType;
  original_recommendation: string;
  correction: string;
  outcome: string;
  notes: string;
  retained_in_hindsight: boolean;
  source: string;
  created_at: string;
}

export interface HistoricalIncidentMatch {
  incident_id: string;
  pipeline_name: string;
  failure_category: string;
  root_cause: string;
  memory_type: string;
  relevance_score?: number | null;
  excerpt: string;
  document_id?: string | null;
}

export interface Recommendation {
  recommendation_id: string;
  incident_id: string;
  action: string;
  reason: string;
  supporting_log_evidence: string[];
  evidence_references: string[];
  historical_incidents: HistoricalIncidentMatch[];
  prior_failed_attempts: Array<{
    incident_id: string;
    pipeline_name: string;
    action: string;
    outcome: string;
  }>;
  prior_successful_fixes: Array<{
    incident_id: string;
    pipeline_name: string;
    fix: string;
    verification_status: string;
  }>;
  risk_or_caution: string;
  verification_steps: string[];
  limitations: string;
  confidence: ConfidenceLevel;
  confidence_explanation: string;
  changed_condition_detected: boolean;
  changed_condition_notes: string;
  memory_mode: MemoryMode;
  memory_retrieved: boolean;
  memory_error?: string | null;
  analysis_source: string;
  requires_human_approval: boolean;
  created_at: string;
}

export interface RetentionLog {
  retention_id: string;
  incident_id: string;
  bank_id: string;
  document_id: string;
  event_type: string;
  status: string;
  summary: string;
  error_message?: string | null;
  created_at: string;
}

export interface IncidentSummary {
  incident_id: string;
  pipeline_id: string;
  pipeline_name: string;
  pipeline_type: string;
  title: string;
  failure_category: string;
  classification_confidence: string;
  error_message: string;
  environment: string;
  status: IncidentStatus;
  root_cause?: string | null;
  is_simulated: boolean;
  scenario_id?: string | null;
  memory_retained: boolean;
  created_at: string;
  updated_at: string;
}

export interface IncidentDetail extends IncidentSummary {
  description: string;
  classification_explanation: string;
  log_content: string;
  log_filename?: string | null;
  parsed_metadata: Record<string, unknown>;
  source_system?: string | null;
  destination_system?: string | null;
  execution_timestamp?: string | null;
  observations: string;
  investigation_summary: string;
  hindsight_document_ids: string[];
  attempts: Attempt[];
  resolutions: Resolution[];
  recommendations: Recommendation[];
  feedbacks: Feedback[];
  retention_logs: RetentionLog[];
}

export interface HealthResponse {
  status: string;
  app_name: string;
  environment: string;
  database: { available: boolean; dialect: string; error?: string | null };
  hindsight: {
    available: boolean;
    base_url: string;
    bank_id: string;
    version?: string | null;
    error?: string | null;
  };
  llm: {
    provider: string;
    model: string;
    configured: boolean;
    available: boolean;
    fallback_enabled: boolean;
    error?: string | null;
  };
  band: {
    enabled: boolean;
    configured: boolean;
    sdk_installed: boolean;
    connected: boolean;
    base_url: string;
    error?: string | null;
  };
}

export interface DashboardResponse {
  incidents: {
    total: number;
    open: number;
    investigating: number;
    resolved: number;
    retained_in_hindsight: number;
  };
  pipelines_simulated: {
    is_simulated: boolean;
    total_pipelines: number;
    successful_runs: number;
    failed_runs: number;
  };
  failure_categories: Array<{ category: string; count: number }>;
  recent_incidents: IncidentSummary[];
  recent_recommendations: Recommendation[];
  recent_retentions: Array<{
    retention_id: string;
    incident_id: string;
    event_type: string;
    status: string;
    summary: string;
    error_message?: string | null;
    created_at: string;
  }>;
  hindsight_status: {
    available: boolean;
    bank_id: string;
    error?: string | null;
  };
}

export interface SimulatedPipeline {
  pipeline_id: string;
  pipeline_name: string;
  pipeline_type: string;
  environment: string;
  source_system: string;
  destination_system: string;
  status: string;
  config_state: Record<string, unknown>;
  total_runs: number;
  successful_runs: number;
  failed_runs: number;
  last_run_at?: string | null;
  last_error?: string | null;
  is_simulated: boolean;
}

export interface ScenarioAction {
  action_id: string;
  label: string;
  description: string;
  requires_approval: boolean;
  expected_outcome: string;
}

export interface Scenario {
  scenario_id: string;
  name: string;
  pipeline_id: string;
  pipeline_name: string;
  pipeline_type: string;
  environment: string;
  title: string;
  description: string;
  error_message: string;
  expected_category: string;
  expected_root_cause: string;
  log_content: string;
  available_actions: ScenarioAction[];
}

export interface EvaluationResult {
  evaluation_id: string;
  incident_id: string;
  memory_off?: Recommendation | null;
  memory_on?: Recommendation | null;
  comparison_summary: {
    memory_off_action: string;
    memory_on_action: string;
    historical_incidents_retrieved: number;
    prior_failed_attempts_surfaced: number;
    prior_successful_fixes_surfaced: number;
    evidence_references: string[];
    memory_retrieved: boolean;
    memory_error?: string | null;
    changed_condition_detected: boolean;
    recommendations_differ: boolean;
  };
  metrics: Record<string, unknown>;
  is_simulated: boolean;
  created_at: string;
}
