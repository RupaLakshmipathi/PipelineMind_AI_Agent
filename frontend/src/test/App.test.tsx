import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { api } from '../api/client';
import type { DashboardResponse, HealthResponse, IncidentDetail, Recommendation } from '../types';

vi.mock('../api/client', () => ({
  api: {
    getHealth: vi.fn(),
    getDashboard: vi.fn(),
    listIncidents: vi.fn(),
    getIncident: vi.fn(),
    createIncident: vi.fn(),
    uploadIncidentLog: vi.fn(),
    analyseIncident: vi.fn(),
    recordAttempt: vi.fn(),
    recordResolution: vi.fn(),
    submitFeedback: vi.fn(),
    retainIncident: vi.fn(),
    runEvaluation: vi.fn(),
    listEvaluations: vi.fn(),
    getMemoryInsights: vi.fn(),
    reflectMemory: vi.fn(),
    listPipelines: vi.fn(),
    listScenarios: vi.fn(),
    triggerScenario: vi.fn(),
    runPipelineAction: vi.fn(),
    sendBandMessage: vi.fn(),
  },
}));

const mockedApi = vi.mocked(api);

const baseHealth: HealthResponse = {
  status: 'ok',
  app_name: 'PipelineMind AI',
  environment: 'development',
  database: { available: true, dialect: 'sqlite', error: null },
  hindsight: { available: true, base_url: 'http://localhost:8888', bank_id: 'pipelinemind-incidents', version: '1.3.2', error: null },
  llm: { provider: 'openai', model: 'gpt-4o-mini', configured: false, available: false, fallback_enabled: true, error: 'Missing key' },
  band: { enabled: false, configured: false, sdk_installed: true, connected: false, base_url: 'https://app.band.ai', error: 'Disabled' },
};

const baseDashboard: DashboardResponse = {
  incidents: { total: 2, open: 0, investigating: 1, resolved: 1, retained_in_hindsight: 1 },
  pipelines_simulated: { is_simulated: true, total_pipelines: 5, successful_runs: 104, failed_runs: 2 },
  failure_categories: [{ category: 'SCHEMA_MISMATCH', count: 2 }],
  recent_incidents: [
    {
      incident_id: 'INC-1001',
      pipeline_id: 'customer_etl',
      pipeline_name: 'Customer ETL Pipeline',
      pipeline_type: 'ETL',
      title: 'Customer ETL schema mismatch',
      failure_category: 'SCHEMA_MISMATCH',
      classification_confidence: 'HIGH',
      error_message: 'ColumnNotFoundException: customer_email does not exist.',
      environment: 'development',
      status: 'RESOLVED',
      root_cause: 'Renamed column',
      is_simulated: true,
      scenario_id: 'demo_incident_1_customer_schema',
      memory_retained: true,
      created_at: '2026-12-17T10:00:00Z',
      updated_at: '2026-12-17T10:05:00Z',
    },
  ],
  recent_recommendations: [],
  recent_retentions: [],
  hindsight_status: { available: true, bank_id: 'pipelinemind-incidents', error: null },
};

const sampleRec: Recommendation = {
  recommendation_id: 'REC-2001',
  incident_id: 'INC-1002',
  action: 'Inspect source schema and update the source-to-target column mapping BEFORE attempting a pipeline restart.',
  reason: 'Hindsight recalled INC-1001 where restart failed and mapping update succeeded.',
  supporting_log_evidence: ['ERROR SchemaMismatchError: Expected order_email but received email_address.'],
  evidence_references: ['INC-1001'],
  historical_incidents: [
    {
      incident_id: 'INC-1001',
      pipeline_name: 'Customer ETL Pipeline',
      failure_category: 'SCHEMA_MISMATCH',
      root_cause: 'Renamed source column',
      memory_type: 'experience',
      relevance_score: 0.92,
      excerpt: 'Restart failed; column mapping update succeeded.',
    },
  ],
  prior_failed_attempts: [
    { incident_id: 'INC-1001', pipeline_name: 'Customer ETL Pipeline', action: 'Restart pipeline', outcome: 'FAILED' },
  ],
  prior_successful_fixes: [
    { incident_id: 'INC-1001', pipeline_name: 'Customer ETL Pipeline', fix: 'Updated column mapping', verification_status: 'ENGINEER_VERIFIED' },
  ],
  risk_or_caution: 'Human engineer approval required.',
  verification_steps: ['Verify mapping in staging and confirm row count.'],
  limitations: '',
  confidence: 'HIGH',
  confidence_explanation: 'Supported by current log and INC-1001.',
  changed_condition_detected: false,
  changed_condition_notes: '',
  memory_mode: 'ON',
  memory_retrieved: true,
  memory_error: null,
  analysis_source: 'heuristic+hindsight',
  requires_human_approval: true,
  created_at: '2026-12-17T11:30:00Z',
};

const sampleIncidentDetail: IncidentDetail = {
  incident_id: 'INC-1002',
  pipeline_id: 'orders_etl',
  pipeline_name: 'Orders ETL Pipeline',
  pipeline_type: 'ETL',
  title: 'Orders ETL failed',
  description: 'Schema mismatch on order_email',
  failure_category: 'SCHEMA_MISMATCH',
  classification_confidence: 'HIGH',
  classification_explanation: 'Matched schema mismatch indicators.',
  error_message: 'SchemaMismatchError: Expected order_email but received email_address.',
  log_content: '2026-12-17T11:30:12Z ERROR SchemaMismatchError: Expected order_email but received email_address.',
  log_filename: 'orders.log',
  parsed_metadata: { task_name: 'validate_orders_schema' },
  environment: 'development',
  status: 'INVESTIGATING',
  is_simulated: false,
  memory_retained: false,
  observations: '',
  investigation_summary: 'Orders ETL failed on renamed column.',
  hindsight_document_ids: [],
  attempts: [],
  resolutions: [],
  recommendations: [sampleRec],
  feedbacks: [],
  retention_logs: [],
  created_at: '2026-12-17T11:30:00Z',
  updated_at: '2026-12-17T11:30:00Z',
};

describe('PipelineMind AI Interactive Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom lacks HTMLDialogElement.showModal/close by default
    HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.showModal || function showModalMock(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = HTMLDialogElement.prototype.close || function closeMock(this: HTMLDialogElement) {
      this.removeAttribute('open');
    };

    mockedApi.getHealth.mockResolvedValue(baseHealth);
    mockedApi.getDashboard.mockResolvedValue(baseDashboard);
    mockedApi.listScenarios.mockResolvedValue({ is_simulated: true, scenarios: [] });
    mockedApi.listIncidents.mockResolvedValue(baseDashboard.recent_incidents);
    mockedApi.getIncident.mockResolvedValue(sampleIncidentDetail);
  });

  it('loads Dashboard with interactive walkthrough and handles error recovery', async () => {
    render(<App />);
    expect(screen.getByText(/Loading live dashboard metrics/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Customer ETL Pipeline')).toBeInTheDocument();
    });
    expect(screen.getByText(/Interactive Two-Incident Hindsight Walkthrough/i)).toBeInTheDocument();

    mockedApi.getDashboard.mockRejectedValueOnce(new Error('Backend connection refused'));
    fireEvent.click(screen.getByText(/Refresh/i));
    await waitFor(() => {
      expect(screen.getByText(/Backend connection refused/i)).toBeInTheDocument();
    });
  });

  it('supports sample presets, log upload, interactive recommendation, and feedback submission', async () => {
    mockedApi.uploadIncidentLog.mockResolvedValue(sampleIncidentDetail);
    mockedApi.analyseIncident.mockResolvedValue(sampleRec);
    mockedApi.submitFeedback.mockResolvedValue({
      feedback_id: 'FDB-1',
      recommendation_id: 'REC-2001',
      incident_id: 'INC-1002',
      feedback_type: 'ACCEPT',
      original_recommendation: sampleRec.action,
      correction: '',
      outcome: 'SUCCESS',
      notes: 'Worked',
      retained_in_hindsight: true,
      source: 'web_ui',
      created_at: '2026-12-17T11:35:00Z',
    });

    render(<App />);
    await waitFor(() => expect(screen.getByText('Customer ETL Pipeline')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Investigate Incident'));
    // Test quick sample preset chip
    fireEvent.click(screen.getByText('+ API Rate Limit (429)'));
    expect(screen.getByDisplayValue(/Inventory API Ingest/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Orders ETL failed/i), { target: { value: 'Orders ETL failed' } });
    fireEvent.change(screen.getByPlaceholderText(/e.g., Orders ETL Pipeline/i), { target: { value: 'Orders ETL Pipeline' } });
    fireEvent.change(screen.getByPlaceholderText(/SchemaMismatchError/i), {
      target: { value: 'SchemaMismatchError: Expected order_email but received email_address.' },
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['ERROR SchemaMismatchError'], 'orders.log', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    fireEvent.click(screen.getByText(/Submit & Analyse Incident/i));

    await waitFor(() => {
      expect(mockedApi.uploadIncidentLog).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Hindsight Memory Retrieved & Applied/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Interactive Verification Checklist/i)).toBeInTheDocument();
    expect(screen.getByText(/Prior Failed Attempts/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Submit Feedback to Hindsight/i));
    await waitFor(() => {
      expect(mockedApi.submitFeedback).toHaveBeenCalledWith(
        'REC-2001',
        expect.objectContaining({ feedback_type: 'ACCEPT', retain_to_memory: true }),
      );
    });
  });

  it('filters Incident History and toggles Memory Mode via topbar', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByText('Customer ETL Pipeline')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /^Memory OFF$/i }));
    expect(screen.getByText(/Baseline: current logs only/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Incident History'));
    await waitFor(() => {
      expect(mockedApi.listIncidents).toHaveBeenCalled();
      expect(screen.getByText('INC-1001')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Search ID, pipeline, error/i), { target: { value: 'NONEXISTENT' } });
    expect(screen.getByText(/No incidents match the selected filters/i)).toBeInTheDocument();
  });
});
