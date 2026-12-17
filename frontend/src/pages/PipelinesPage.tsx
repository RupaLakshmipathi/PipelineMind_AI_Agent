import React, { useEffect, useState } from 'react';
import { AlertCircle, Play, RefreshCw, Server } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type { Scenario, SimulatedPipeline } from '../types';

interface Props {
  onIncidentCreated: (incidentId: string) => void;
}

export const PipelinesPage: React.FC<Props> = ({ onIncidentCreated }) => {
  const [pipelines, setPipelines] = useState<SimulatedPipeline[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [recentRuns, setRecentRuns] = useState<Array<{
    run_id: string;
    pipeline_id: string;
    scenario_id?: string | null;
    status: string;
    error_message?: string | null;
    incident_id?: string | null;
    finished_at: string;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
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
  };

  useEffect(() => {
    load();
  }, []);

  const handleTrigger = async (scenarioId: string) => {
    setTriggeringId(scenarioId);
    setError(null);
    try {
      const res = await api.triggerScenario(scenarioId);
      onIncidentCreated(res.incident.incident_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger scenario.');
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
          <button className="btn btn-sm" onClick={load} disabled={loading}><RefreshCw size={13} /> Refresh</button>
        </div>
        <div className="grid-2">
          {scenarios.map((sc) => (
            <div key={sc.scenario_id} className="card" style={{ background: 'var(--surface-2)' }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <strong>{sc.name}</strong>
                <StatusBadge value={sc.expected_category} />
              </div>
              <p className="muted" style={{ fontSize: '0.82rem', margin: '4px 0 10px' }}>{sc.description}</p>
              <div className="log-box" style={{ maxHeight: 90, marginBottom: 10 }}>{sc.error_message}</div>
              <button
                className="btn btn-primary btn-sm"
                disabled={triggeringId === sc.scenario_id}
                onClick={() => handleTrigger(sc.scenario_id)}
              >
                <Play size={13} />
                {triggeringId === sc.scenario_id ? 'Triggering...' : 'Simulate Failure & Investigate'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Pipeline Monitoring <StatusBadge value="SIMULATED" /></h2>
        </div>
        {loading ? (
          <div>Loading simulated pipelines...</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pipeline</th>
                  <th>Type / Env</th>
                  <th>Source → Target</th>
                  <th>Status</th>
                  <th>Runs (OK / Fail)</th>
                  <th>Active Config State</th>
                </tr>
              </thead>
              <tbody>
                {pipelines.map((p) => (
                  <tr key={p.pipeline_id}>
                    <td>
                      <strong>{p.pipeline_name}</strong>
                      <div className="mono muted" style={{ fontSize: '0.74rem' }}>{p.pipeline_id}</div>
                    </td>
                    <td>{p.pipeline_type} / {p.environment}</td>
                    <td className="mono" style={{ fontSize: '0.78rem' }}>{p.source_system} → {p.destination_system}</td>
                    <td><StatusBadge value={p.status} /></td>
                    <td>
                      {p.total_runs} (<span style={{ color: '#6ee7b7' }}>{p.successful_runs}</span> / <span style={{ color: '#fca5a5' }}>{p.failed_runs}</span>)
                    </td>
                    <td className="mono" style={{ fontSize: '0.74rem', maxWidth: 280 }}>{JSON.stringify(p.config_state)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
                  <th>Run ID</th>
                  <th>Pipeline</th>
                  <th>Status</th>
                  <th>Incident</th>
                  <th>Error</th>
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
                        <button className="btn btn-sm" onClick={() => onIncidentCreated(r.incident_id!)}>
                          {r.incident_id}
                        </button>
                      ) : '—'}
                    </td>
                    <td className="muted" style={{ fontSize: '0.8rem' }}>{r.error_message || 'Completed cleanly'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
};
