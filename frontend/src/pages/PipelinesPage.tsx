import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, Play, RefreshCw, Server, X } from 'lucide-react';
import { api } from '../api/client';
import { LogViewer } from '../components/LogViewer';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';
import type { Scenario, SimulatedPipeline } from '../types';

interface Props {
  onIncidentCreated: (incidentId: string) => void;
}

export const PipelinesPage: React.FC<Props> = ({ onIncidentCreated }) => {
  const { pushToast } = useToast();
  const [pipelines, setPipelines] = useState<SimulatedPipeline[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [recentRuns, setRecentRuns] = useState<Array<{
    run_id: string;
    pipeline_id: string;
    scenario_id?: string | null;
    status: string;
    error_message?: string | null;
    log_output: string;
    incident_id?: string | null;
    finished_at: string;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedRunLog, setSelectedRunLog] = useState<{ runId: string; pipelineId: string; log: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, sRes] = await Promise.all([api.listPipelines(), api.listScenarios()]);
      setPipelines(pRes.pipelines);
      setRecentRuns(pRes.recent_runs);
      setScenarios(sRes.scenarios);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load simulated pipelines.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (selectedRunLog && !dlg.open) dlg.showModal();
    if (!selectedRunLog && dlg.open) dlg.close();
  }, [selectedRunLog]);

  const handleTrigger = async (scenarioId: string) => {
    setTriggeringId(scenarioId);
    setError(null);
    try {
      const res = await api.triggerScenario(scenarioId);
      pushToast('info', `Simulated failure ${res.incident.incident_id} created.`);
      onIncidentCreated(res.incident.incident_id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to trigger scenario.';
      setError(msg);
      pushToast('error', msg);
    } finally {
      setTriggeringId(null);
    }
  };

  return (
    <>
      <div className="alert alert-info">
        <Server size={18} />
        <div>
          <strong>Simulated ETL/ELT Environment:</strong> All pipelines and runs on this page are clearly labeled <StatusBadge value="SIMULATED" /> for reproducible MVP troubleshooting without touching production infrastructure.
        </div>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <div>{error}</div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Reproducible Failure Scenarios <StatusBadge value="SIMULATED" /></h2>
          <button type="button" className="btn btn-sm" onClick={load} disabled={loading}><RefreshCw size={13} /> Refresh</button>
        </div>
        <div className="grid-2">
          {scenarios.map((sc) => (
            <div key={sc.scenario_id} className="card card-interactive" style={{ background: 'var(--surface-2)', cursor: 'default' }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <strong>{sc.name}</strong>
                <StatusBadge value={sc.expected_category} />
              </div>
              <p className="muted" style={{ fontSize: '0.82rem', margin: '4px 0 10px' }}>{sc.description}</p>
              <div className="log-box mono" style={{ maxHeight: 88, marginBottom: 10 }}>{sc.error_message}</div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="muted" style={{ fontSize: '0.76rem' }}>{sc.available_actions.length} interactive actions</span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={triggeringId === sc.scenario_id}
                  onClick={() => handleTrigger(sc.scenario_id)}
                >
                  <Play size={13} />
                  {triggeringId === sc.scenario_id ? 'Triggering...' : 'Simulate Failure & Investigate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Pipeline Monitoring <StatusBadge value="SIMULATED" /></h2>
        </div>
        {loading ? (
          <div className="skeleton" style={{ height: 50 }} />
        ) : (
          <div className="grid-2">
            {pipelines.map((p) => (
              <div key={p.pipeline_id} className="card" style={{ background: 'var(--surface-2)' }}>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <div>
                    <strong>{p.pipeline_name}</strong>
                    <div className="mono muted" style={{ fontSize: '0.74rem' }}>{p.pipeline_id} • {p.pipeline_type} • {p.environment}</div>
                  </div>
                  <StatusBadge value={p.status} />
                </div>

                <div className="row" style={{ padding: '8px 10px', borderRadius: 8, background: '#0b101b', border: '1px solid var(--border)', marginBottom: 10, fontSize: '0.78rem' }}>
                  <span className="mono">{p.source_system}</span>
                  <ArrowRight size={13} color="#60a5fa" />
                  <span className="badge badge-blue">{p.pipeline_type}</span>
                  <ArrowRight size={13} color="#60a5fa" />
                  <span className="mono">{p.destination_system}</span>
                </div>

                <div className="row" style={{ justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 8 }}>
                  <span>Total Runs: <strong>{p.total_runs}</strong></span>
                  <span style={{ color: '#6ee7b7' }}>Success: {p.successful_runs}</span>
                  <span style={{ color: '#fca5a5' }}>Failed: {p.failed_runs}</span>
                </div>

                <details>
                  <summary style={{ cursor: 'pointer', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Inspect Active Config State
                  </summary>
                  <pre className="log-box mono" style={{ marginTop: 8, maxHeight: 130 }}>
                    {JSON.stringify(p.config_state, null, 2)}
                  </pre>
                </details>
              </div>
            ))}
          </div>
        )}
      </div>

      {recentRuns.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Simulated Runs <StatusBadge value="SIMULATED" /></h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Run ID</th>
                  <th scope="col">Pipeline</th>
                  <th scope="col">Status</th>
                  <th scope="col">Incident</th>
                  <th scope="col">Error / Logs</th>
                </tr>
              </thead>
              <tbody>
                {recentRuns.map((r) => (
                  <tr key={r.run_id}>
                    <td className="mono">{r.run_id}</td>
                    <td className="mono">{r.pipeline_id}</td>
                    <td><StatusBadge value={r.status} /></td>
                    <td>
                      {r.incident_id ? (
                        <button type="button" className="btn btn-sm" onClick={() => onIncidentCreated(r.incident_id!)}>
                          {r.incident_id}
                        </button>
                      ) : '—'}
                    </td>
                    <td>
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <span className="muted" style={{ fontSize: '0.8rem' }}>{r.error_message || 'Completed cleanly'}</span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setSelectedRunLog({ runId: r.run_id, pipelineId: r.pipeline_id, log: r.log_output })}
                        >
                          <Eye size={12} /> View Log
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <dialog
        ref={dialogRef}
        className="app-dialog"
        aria-labelledby="run-log-dialog-title"
        onClose={() => setSelectedRunLog(null)}
      >
        <div style={{ padding: 16, borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 id="run-log-dialog-title" style={{ margin: 0, fontSize: '0.98rem' }}>
            Simulated Run Log • {selectedRunLog?.runId} ({selectedRunLog?.pipelineId})
          </h1>
          <button type="button" className="btn btn-sm" onClick={() => setSelectedRunLog(null)}><X size={14} /> Close</button>
        </div>
        <div style={{ padding: 16 }}>
          {selectedRunLog && <LogViewer content={selectedRunLog.log} title={selectedRunLog.runId} maxHeight={360} />}
        </div>
      </dialog>
    </>
  );
};
