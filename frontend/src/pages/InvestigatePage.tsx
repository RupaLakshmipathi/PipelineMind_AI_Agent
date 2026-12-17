import React, { useEffect, useState } from 'react';
import { AlertCircle, FileUp, Play, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type { MemoryMode, Scenario } from '../types';

interface Props {
  memoryMode: MemoryMode;
  onIncidentReady: (incidentId: string) => void;
}

export const InvestigatePage: React.FC<Props> = ({ memoryMode, onIncidentReady }) => {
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
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedScenario, setSelectedScenario] = useState('');
  const [runAnalysisNow, setRunAnalysisNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listScenarios().then((res) => setScenarios(res.scenarios)).catch(() => {});
  }, []);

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
      onIncidentReady(created.incident_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit incident.');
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
      onIncidentReady(res.incident.incident_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run simulated scenario.');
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

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 14 }}>
            <AlertCircle size={18} />
            <div>{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-group">
            <label className="form-label">Incident Title *</label>
            <input
              className="input"
              required
              placeholder="e.g., Orders ETL failed on missing order_email column"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="form-group">
              <label className="form-label">Pipeline Name *</label>
              <input
                className="input"
                required
                placeholder="e.g., Orders ETL Pipeline"
                value={pipelineName}
                onChange={(e) => setPipelineName(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Pipeline Type / Env</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select className="select" value={pipelineType} onChange={(e) => setPipelineType(e.target.value)}>
                  <option value="ETL">ETL</option>
                  <option value="ELT">ELT</option>
                  <option value="DBT">DBT</option>
                  <option value="API_INGEST">API_INGEST</option>
                  <option value="STREAMING">STREAMING</option>
                </select>
                <select className="select" value={environment} onChange={(e) => setEnvironment(e.target.value)}>
                  <option value="development">development</option>
                  <option value="staging">staging</option>
                  <option value="production-simulated">production-simulated</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="form-group">
              <label className="form-label">Source System</label>
              <input className="input" placeholder="e.g., orders_postgres" value={sourceSystem} onChange={(e) => setSourceSystem(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Destination System</label>
              <input className="input" placeholder="e.g., warehouse_orders" value={destinationSystem} onChange={(e) => setDestinationSystem(e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Error Message *</label>
            <input
              className="input mono"
              required
              placeholder="e.g., SchemaMismatchError: Expected order_email but received email_address."
              value={errorMessage}
              onChange={(e) => setErrorMessage(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Upload Log File (.log, .txt, .json, .csv — max 2MB)</label>
            <input
              type="file"
              accept=".log,.txt,.json,.csv"
              className="input"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>

          {!file && (
            <div className="form-group">
              <label className="form-label">Or Paste Execution Logs</label>
              <textarea
                className="textarea mono"
                placeholder="Paste stack trace or execution logs here..."
                value={logContent}
                onChange={(e) => setLogContent(e.target.value)}
              />
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Engineer Observations (optional)</label>
            <input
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
                setErrorMessage('');
                setLogContent('');
                setObservations('');
                setFile(null);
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
          Select a deterministic ETL/ELT scenario to generate realistic logs, trigger a simulated pipeline failure, and investigate it with Hindsight.
        </p>

        <div className="form-group" style={{ marginBottom: 14 }}>
          <label className="form-label">Simulated Scenario</label>
          <select className="select" value={selectedScenario} onChange={(e) => setSelectedScenario(e.target.value)}>
            <option value="">-- Select a scenario --</option>
            {scenarios.map((s) => (
              <option key={s.scenario_id} value={s.scenario_id}>{s.name}</option>
            ))}
          </select>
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
              <div className="log-box">{sc.log_content}</div>
            </div>
          );
        })()}

        <button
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
