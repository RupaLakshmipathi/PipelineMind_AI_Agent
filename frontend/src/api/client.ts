import type {
  Attempt,
  DashboardResponse,
  EvaluationResult,
  Feedback,
  HealthResponse,
  IncidentDetail,
  IncidentSummary,
  MemoryMode,
  Recommendation,
  Resolution,
  Scenario,
  SimulatedPipeline,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === 'string') {
        message = data.detail;
      } else if (data?.detail?.message) {
        message = `${data.detail.message} ${data.detail.hindsight_error || ''}`.trim();
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<HealthResponse>('/api/health'),
  getDashboard: () => request<DashboardResponse>('/api/dashboard'),

  listIncidents: (params?: { status?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.category) qs.set('category', params.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<IncidentSummary[]>(`/api/incidents${suffix}`);
  },

  getIncident: (id: string) => request<IncidentDetail>(`/api/incidents/${id}`),

  createIncident: (payload: {
    title: string;
    pipeline_name: string;
    pipeline_type?: string;
    environment?: string;
    error_message: string;
    log_content?: string;
    description?: string;
    source_system?: string;
    destination_system?: string;
    observations?: string;
  }) =>
    request<IncidentDetail>('/api/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadIncidentLog: (formData: FormData) =>
    request<IncidentDetail>('/api/incidents/upload', {
      method: 'POST',
      body: formData,
    }),

  analyseIncident: (id: string, memoryMode: MemoryMode) =>
    request<Recommendation>(`/api/incidents/${id}/analyse`, {
      method: 'POST',
      body: JSON.stringify({ memory_mode: memoryMode }),
    }),

  recordAttempt: (
    incidentId: string,
    payload: {
      action: string;
      reason: string;
      conditions?: string;
      result: 'SUCCESS' | 'FAILED' | 'PARTIAL' | 'INCONCLUSIVE';
      notes?: string;
      retain_to_memory?: boolean;
    },
  ) =>
    request<Attempt>(`/api/incidents/${incidentId}/attempts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  recordResolution: (
    incidentId: string,
    payload: {
      root_cause: string;
      fix_description: string;
      verification_status: 'UNVERIFIED' | 'ENGINEER_VERIFIED' | 'TEST_VERIFIED';
      outcome: 'SUCCESS' | 'PARTIAL' | 'FAILED';
      supporting_notes?: string;
      conditions?: string;
      retain_to_memory?: boolean;
    },
  ) =>
    request<Resolution>(`/api/incidents/${incidentId}/resolution`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitFeedback: (
    recommendationId: string,
    payload: {
      feedback_type: 'ACCEPT' | 'REJECT' | 'CORRECTION' | 'NEEDS_MORE_EVIDENCE';
      correction?: string;
      outcome?: 'SUCCESS' | 'FAILED' | 'PARTIAL' | 'PENDING_VERIFICATION';
      notes?: string;
      retain_to_memory?: boolean;
    },
  ) =>
    request<Feedback>(`/api/recommendations/${recommendationId}/feedback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  retainIncident: (incidentId: string) =>
    request<{ success: boolean; document_id: string; bank_id: string }>(
      `/api/incidents/${incidentId}/retain`,
      { method: 'POST' },
    ),

  runEvaluation: (incidentId: string) =>
    request<EvaluationResult>('/api/evaluate', {
      method: 'POST',
      body: JSON.stringify({ incident_id: incidentId }),
    }),

  listEvaluations: () => request<EvaluationResult[]>('/api/evaluations'),

  getMemoryInsights: () =>
    request<{
      hindsight_health: HealthResponse['hindsight'];
      hindsight_memories: {
        success: boolean;
        items: Array<{
          id: string;
          text: string;
          type: string;
          document_id?: string;
          metadata: Record<string, string>;
          tags: string[];
        }>;
        total: number;
        error?: string | null;
      };
      recurring_patterns: Array<{ category: string; count: number }>;
      failed_attempts: Attempt[];
      successful_fixes: Resolution[];
      feedback_history: Feedback[];
      changed_condition_events: Recommendation[];
      retention_logs: Array<{
        retention_id: string;
        incident_id: string;
        bank_id: string;
        document_id: string;
        event_type: string;
        status: string;
        summary: string;
        error_message?: string | null;
        created_at: string;
      }>;
    }>('/api/memory/insights'),

  reflectMemory: (query: string) =>
    request<{ success: boolean; text: string; based_on?: unknown }>('/api/memory/reflect', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  listPipelines: () =>
    request<{
      is_simulated: boolean;
      pipelines: SimulatedPipeline[];
      recent_runs: Array<{
        run_id: string;
        pipeline_id: string;
        scenario_id?: string | null;
        status: string;
        error_message?: string | null;
        log_output: string;
        incident_id?: string | null;
        is_simulated: boolean;
        finished_at: string;
      }>;
    }>('/api/pipelines'),

  listScenarios: () => request<{ is_simulated: boolean; scenarios: Scenario[] }>('/api/scenarios'),

  triggerScenario: (scenarioId: string) =>
    request<{
      is_simulated: boolean;
      scenario_id: string;
      run_id: string;
      incident: IncidentDetail;
      available_actions: Scenario['available_actions'];
    }>(`/api/scenarios/${scenarioId}/trigger`, { method: 'POST' }),

  runPipelineAction: (
    pipelineId: string,
    payload: { action_id: string; human_approved: boolean; notes?: string },
    params?: { scenario_id?: string; incident_id?: string },
  ) => {
    const qs = new URLSearchParams();
    if (params?.scenario_id) qs.set('scenario_id', params.scenario_id);
    if (params?.incident_id) qs.set('incident_id', params.incident_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      run_id: string;
      pipeline_id: string;
      action_id: string;
      status: string;
      error_message?: string | null;
      log_output: string;
      pipeline_status: string;
      config_state: Record<string, unknown>;
      is_simulated: boolean;
    }>(`/api/pipelines/${pipelineId}/actions${suffix}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sendBandMessage: (payload: {
    room_id: string;
    sender: string;
    message: string;
    incident_id?: string;
    recommendation_id?: string;
  }) =>
    request<{
      action: string;
      incident_id: string;
      recommendation_id: string;
      feedback_id?: string;
      failure_category?: string;
      memory_retrieved?: boolean;
      evidence_references?: string[];
      retained_in_hindsight?: boolean;
      retention_error?: string | null;
      reply_text: string;
      band_delivery: { posted_to_band: boolean; reason?: string; error?: string };
    }>('/api/band/message', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
