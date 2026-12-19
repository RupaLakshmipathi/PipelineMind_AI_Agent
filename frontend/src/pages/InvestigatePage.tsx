import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, FileUp, Play, Sparkles, UploadCloud, X } from 'lucide-react';
import { api } from '../api/client';
import { LogViewer } from '../components/LogViewer';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';
import type { MemoryMode, Scenario } from '../types';

interface Props {
  memoryMode: MemoryMode;
  onIncidentReady: (incidentId: string) => void;
}

const SAMPLE_PRESETS = [
  {
    label: 'Schema Mismatch',
    title: 'Customer ETL failed: missing customer_email column',
    pipelineName: 'Customer ETL Pipeline',
    pipelineType: 'ETL',
    sourceSystem: 'crm_postgres',
    destinationSystem: 'warehouse_customers',
    errorMessage: 'ColumnNotFoundException: customer_email does not exist.',
    logContent:
      "2026-12-17T09:14:02Z INFO  pipeline=customer_etl task=extract_customer_records Starting extraction\n2026-12-17T09:14:04Z ERROR pipeline=customer_etl task=extract_customer_records ColumnNotFoundException: customer_email does not exist.\n2026-12-17T09:14:04Z DEBUG pipeline=customer_etl Available columns: ['customer_id', 'full_name', 'email_address']",
  },
  {
    label: 'API Rate Limit (429)',
    title: 'Vendor API sync throttled with HTTP 429',
    pipelineName: 'Inventory API Ingest',
    pipelineType: 'API_INGEST',
    sourceSystem: 'vendor_rest_api',
    destinationSystem: 'staging_inventory',
    errorMessage: 'HTTPError 429: Too Many Requests - API rate limit exceeded (Retry-After: 60).',
    logContent:
      '2026-12-17T04:12:18Z INFO  pipeline=inventory_api_ingest task=fetch_batches concurrency=16\n2026-12-17T04:12:20Z WARN  pipeline=inventory_api_ingest HTTP 429 Retry-After: 60\n2026-12-17T04:12:21Z ERROR pipeline=inventory_api_ingest HTTPError 429: Too Many Requests',
  },
  {
    label: 'DB Connection Failure',
    title: 'Warehouse load failed: PostgreSQL connection refused',
    pipelineName: 'Customer Warehouse Sync',
    pipelineType: 'ETL',
    sourceSystem: 'analytics_postgres',
    destinationSystem: 'reporting_mart',
    errorMessage: 'OperationalError: could not connect to server: Connection refused on analytics-pg:5432.',
    logContent:
      '2026-12-17T06:00:01Z INFO  pipeline=warehouse_db_conn task=connect_target Opening pool\n2026-12-17T06:00:05Z ERROR pipeline=warehouse_db_conn OperationalError: could not connect to server: Connection refused on analytics-pg:5432',
  },
];

export const InvestigatePage: React.FC<Props> = ({ memoryMode, onIncidentReady }) => {
  const { pushToast } = useToast();
  const baseId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [pipelineName, setPipelineName] = useState('');
  const [pipelineType, setPipelineType] = useState('ETL');
  const [environment, setEnvironment] = useState('development');
  const [sourceSystem, setSourceSystem] = useState('');
  const [destinationSystem, setDestinationSystem] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [logContent, setLogContent] = useState('');
  const [observations, setObservations] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState('');
  const [dragging, setDragging] = useState(false);

  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedScenario, setSelectedScenario] = useState('');
  const [runAnalysisNow, setRunAnalysisNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listScenarios().then((res) => setScenarios(res.scenarios)).catch(() => {});
  }, []);

  const handleSelectFile = async (chosen: File | null) => {
    setFile(chosen);
    if (!chosen) {
      setFilePreview('');
      return;
    }
    try {
      const txt = await chosen.text();
      setFilePreview(txt.slice(0, 4000));
    } catch {
      setFilePreview('');
    }
  };

  const applyPreset = (preset: (typeof SAMPLE_PRESETS)[number]) => {
    setFile(null);
    setFilePreview('');
    setTitle(preset.title);
    setPipelineName(preset.pipelineName);
    setPipelineType(preset.pipelineType);
    setSourceSystem(preset.sourceSystem);
    setDestinationSystem(preset.destinationSystem);
    setErrorMessage(preset.errorMessage);
    setLogContent(preset.logContent);
    pushToast('info', `Loaded "${preset.label}" sample log preset.`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let created;
      if (file) {
        const fd = new FormData();
        fd.append('title', title);
        fd.append('pipeline_name', pipelineName);
        fd.append('pipeline_type', pipelineType);
        fd.append('environment', environment);
        fd.append('error_message', errorMessage);
        if (sourceSystem) fd.append('source_system', sourceSystem);
        if (destinationSystem) fd.append('destination_system', destinationSystem);
        if (observations) fd.append('observations', observations);
        fd.append('file', file);
        created = await api.uploadIncidentLog(fd);
      } else {
        created = await api.createIncident({
          title,
          pipeline_name: pipelineName,
          pipeline_type: pipelineType,
          environment,
          source_system: sourceSystem || undefined,
          destination_system: destinationSystem || undefined,
          error_message: errorMessage,
          log_content: logContent,
          observations,
        });
      }

      if (runAnalysisNow) {
        await api.analyseIncident(created.incident_id, memoryMode);
      }
      pushToast('success', `Incident ${created.incident_id} created${runAnalysisNow ? ` & analysed (Memory ${memoryMode})` : ''}.`);
      onIncidentReady(created.incident_id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to submit incident.';
      setError(msg);
      pushToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTriggerScenario = async () => {
    if (!selectedScenario) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.triggerScenario(selectedScenario);
      if (runAnalysisNow) {
        await api.analyseIncident(res.incident.incident_id, memoryMode);
      }
      pushToast('success', `Simulated incident ${res.incident.incident_id} ready.`);
      onIncidentReady(res.incident.incident_id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to run simulated scenario.';
      setError(msg);
      pushToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><FileUp size={18} /> Submit or Upload Pipeline Incident</h2>
          <StatusBadge value={`Memory ${memoryMode}`} />
        </div>

        <div style={{ marginBottom: 14 }}>
          <div className="form-label" style={{ marginBottom: 6 }}>Quick Sample Presets</div>
          <div className="row">
            {SAMPLE_PRESETS.map((p) => (
              <button key={p.label} type="button" className="chip-btn" onClick={() => applyPreset(p)}>
                + {p.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 14 }}>
            <AlertCircle size={18} />
            <div>{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-group">
            <label htmlFor={`${baseId}-title`} className="form-label">Incident Title *</label>
            <input
              id={`${baseId}-title`}
              className="input"
              required
              placeholder="e.g., Orders ETL failed on missing order_email column"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="form-group">
              <label htmlFor={`${baseId}-pname`} className="form-label">Pipeline Name *</label>
              <input
                id={`${baseId}-pname`}
                className="input"
                required
                placeholder="e.g., Orders ETL Pipeline"
                value={pipelineName}
                onChange={(e) => setPipelineName(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor={`${baseId}-ptype`} className="form-label">Pipeline Type / Env</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select id={`${baseId}-ptype`} className="select" value={pipelineType} onChange={(e) => setPipelineType(e.target.value)}>
                  <option value="ETL">ETL</option>
                  <option value="ELT">ELT</option>
                  <option value="DBT">DBT</option>
                  <option value="API_INGEST">API_INGEST</option>
                  <option value="STREAMING">STREAMING</option>
                </select>
                <select aria-label="Environment" className="select" value={environment} onChange={(e) => setEnvironment(e.target.value)}>
                  <option value="development">development</option>
                  <option value="staging">staging</option>
                  <option value="production-simulated">production-simulated</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="form-group">
              <label htmlFor={`${baseId}-src`} className="form-label">Source System</label>
              <input id={`${baseId}-src`} className="input" placeholder="e.g., orders_postgres" value={sourceSystem} onChange={(e) => setSourceSystem(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor={`${baseId}-dst`} className="form-label">Destination System</label>
              <input id={`${baseId}-dst`} className="input" placeholder="e.g., warehouse_orders" value={destinationSystem} onChange={(e) => setDestinationSystem(e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor={`${baseId}-err`} className="form-label">Error Message *</label>
            <input
              id={`${baseId}-err`}
              className="input mono"
              required
              placeholder="e.g., SchemaMismatchError: Expected order_email but received email_address."
              value={errorMessage}
              onChange={(e) => setErrorMessage(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor={`${baseId}-file`} className="form-label">Upload Log File (.log, .txt, .json, .csv — max 2MB)</label>
            <div
              className={`dropzone ${dragging ? 'dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const dropped = e.dataTransfer.files?.[0] || null;
                if (dropped) handleSelectFile(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadCloud size={22} style={{ color: '#60a5fa', marginBottom: 4 }} />
              {file ? (
                <div className="row" style={{ justifyContent: 'center' }}>
                  <span className="mono" style={{ fontSize: '0.84rem' }}>{file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectFile(null);
                    }}
                  >
                    <X size={12} /> Remove
                  </button>
                </div>
              ) : (
                <div className="muted" style={{ fontSize: '0.82rem' }}>
                  Drag & drop a log file here, or click to browse
                </div>
              )}
              <input
                id={`${baseId}-file`}
                ref={fileInputRef}
                type="file"
                accept=".log,.txt,.json,.csv"
                className="visually-hidden"
                onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          {file && filePreview && (
            <div>
              <div className="form-label" style={{ marginBottom: 4 }}>Uploaded File Preview</div>
              <LogViewer content={filePreview} title="uploaded file preview" maxHeight={160} />
            </div>
          )}

          {!file && (
            <div className="form-group">
              <label htmlFor={`${baseId}-logs`} className="form-label">Or Paste Execution Logs</label>
              <textarea
                id={`${baseId}-logs`}
                className="textarea mono"
                placeholder="Paste stack trace or execution logs here..."
                value={logContent}
                onChange={(e) => setLogContent(e.target.value)}
              />
            </div>
          )}

          <div className="form-group">
            <label htmlFor={`${baseId}-obs`} className="form-label">Engineer Observations (optional)</label>
            <input
              id={`${baseId}-obs`}
              className="input"
              placeholder="Any context noticed during initial triage"
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
            />
          </div>

          <label className="row" style={{ fontSize: '0.84rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={runAnalysisNow} onChange={(e) => setRunAnalysisNow(e.target.checked)} />
            Immediately run AI Troubleshooting & Hindsight Recall (Memory {memoryMode})
          </label>

          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Sparkles size={15} />
              {submitting ? 'Analysing...' : 'Submit & Analyse Incident'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setTitle('');
                setPipelineName('');
                setSourceSystem('');
                setDestinationSystem('');
                setErrorMessage('');
                setLogContent('');
                setObservations('');
                handleSelectFile(null);
              }}
            >
              Clear Form
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Play size={18} /> Launch Simulated Failure Scenario</h2>
          <StatusBadge value="SIMULATED" />
        </div>
        <p className="muted" style={{ fontSize: '0.85rem', marginTop: 0 }}>
          Pick a deterministic ETL/ELT scenario below to generate realistic logs, trigger a simulated pipeline failure, and investigate it with Hindsight.
        </p>

        <div className="form-group" style={{ marginBottom: 14 }}>
          <label htmlFor={`${baseId}-scenario`} className="form-label">Simulated Scenario</label>
          <select id={`${baseId}-scenario`} className="select" value={selectedScenario} onChange={(e) => setSelectedScenario(e.target.value)}>
            <option value="">-- Select a scenario --</option>
            {scenarios.map((s) => (
              <option key={s.scenario_id} value={s.scenario_id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="row" style={{ marginBottom: 14 }}>
          {scenarios.map((s) => (
            <button
              key={s.scenario_id}
              type="button"
              className={`chip-btn ${selectedScenario === s.scenario_id ? 'active' : ''}`}
              onClick={() => setSelectedScenario(s.scenario_id)}
            >
              {s.pipeline_name}
            </button>
          ))}
        </div>

        {selectedScenario && (() => {
          const sc = scenarios.find((x) => x.scenario_id === selectedScenario);
          if (!sc) return null;
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
              <div className="row">
                <StatusBadge value={sc.expected_category} />
                <span className="muted" style={{ fontSize: '0.8rem' }}>Pipeline: {sc.pipeline_name}</span>
              </div>
              <div className="muted" style={{ fontSize: '0.84rem' }}>{sc.description}</div>
              <LogViewer content={sc.log_content} title={sc.name} maxHeight={190} />
            </div>
          );
        })()}

        <button
          type="button"
          className="btn btn-primary"
          disabled={!selectedScenario || submitting}
          onClick={handleTriggerScenario}
        >
          <Play size={15} />
          {submitting ? 'Triggering...' : 'Trigger Scenario & Investigate'}
        </button>
      </div>
    </div>
  );
};
