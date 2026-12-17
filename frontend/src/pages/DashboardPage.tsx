import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Brain, CheckCircle2, Database, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type { DashboardResponse, MemoryMode } from '../types';

interface Props {
  memoryMode: MemoryMode;
  onOpenIncident: (incidentId: string) => void;
  onNavigate: (tab: string) => void;
}

export const DashboardPage: React.FC<Props> = ({ memoryMode, onOpenIncident, onNavigate }) => {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <div className="card">Loading live dashboard metrics from backend...</div>;
  }

  if (error || !data) {
    return (
      <div className="alert alert-error">
        <AlertTriangle size={18} />
        <div>
          <strong>Dashboard Error:</strong> {error || 'Unknown error'}
          <div style={{ marginTop: 8 }}>
            <button className="btn btn-sm" onClick={load}>Retry</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {!data.hindsight_status.available && (
        <div className="alert alert-warn">
          <AlertTriangle size={18} />
          <div>
            <strong>Hindsight Service Unavailable:</strong> {data.hindsight_status.error || 'Cannot reach Hindsight server.'}
            <div className="muted" style={{ fontSize: '0.8rem', marginTop: 2 }}>
              Database incident tracking continues normally, but Hindsight recall/retain operations will report an error until Hindsight is running.
            </div>
          </div>
        </div>
      )}

      <div className="grid-4">
        <div className="card">
          <div className="stat-label">Total Incidents (DB)</div>
          <div className="stat-value">{data.incidents.total}</div>
          <div className="row" style={{ fontSize: '0.78rem' }}>
            <StatusBadge value={`OPEN: ${data.incidents.open}`} />
            <StatusBadge value={`RESOLVED: ${data.incidents.resolved}`} />
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Retained in Hindsight</div>
          <div className="stat-value">{data.incidents.retained_in_hindsight}</div>
          <div className="muted" style={{ fontSize: '0.78rem' }}>
            Bank: <span className="mono">{data.hindsight_status.bank_id}</span>
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Pipelines <StatusBadge value="SIMULATED" /></div>
          <div className="stat-value">{data.pipelines_simulated.total_pipelines}</div>
          <div className="row" style={{ fontSize: '0.78rem' }}>
            <span style={{ color: '#6ee7b7' }}>Success runs: {data.pipelines_simulated.successful_runs}</span>
            <span style={{ color: '#fca5a5' }}>Failed: {data.pipelines_simulated.failed_runs}</span>
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Active Agent Memory Mode</div>
          <div className="stat-value" style={{ fontSize: '1.35rem', marginTop: 8 }}>
            <StatusBadge value={memoryMode === 'ON' ? 'ON' : 'OFF'} />
          </div>
          <div className="muted" style={{ fontSize: '0.78rem', marginTop: 6 }}>
            {memoryMode === 'ON' ? 'Hindsight recall & reflection enabled' : 'Baseline: current logs only'}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Activity size={17} /> Recent Pipeline Incidents</h2>
            <div className="row">
              <button className="btn btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
              <button className="btn btn-primary btn-sm" onClick={() => onNavigate('investigate')}>New Incident</button>
            </div>
          </div>
          {data.recent_incidents.length === 0 ? (
            <div className="muted" style={{ fontSize: '0.86rem' }}>
              No incidents recorded yet. Go to <strong>Investigate</strong> or <strong>Pipelines (Simulated)</strong> to trigger Scenario 1!
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Pipeline</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Memory</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent_incidents.map((inc) => (
                    <tr key={inc.incident_id} style={{ cursor: 'pointer' }} onClick={() => onOpenIncident(inc.incident_id)}>
                      <td className="mono">{inc.incident_id}</td>
                      <td>
                        <div>{inc.pipeline_name}</div>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>{inc.title}</div>
                      </td>
                      <td><StatusBadge value={inc.failure_category} /></td>
                      <td><StatusBadge value={inc.status} /></td>
                      <td>{inc.memory_retained ? <StatusBadge value="RETAINED" /> : <span className="muted">Not yet</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Database size={17} /> Failure Categories & Memory Activity</h2>
            <button className="btn btn-sm" onClick={() => onNavigate('insights')}><Brain size={13} /> Memory Insights</button>
          </div>
          <div style={{ marginBottom: 16 }}>
            <div className="form-label" style={{ marginBottom: 8 }}>Common Failure Categories</div>
            {data.failure_categories.length === 0 ? (
              <div className="muted" style={{ fontSize: '0.84rem' }}>No classified incidents yet.</div>
            ) : (
              <div className="row">
                {data.failure_categories.map((fc) => (
                  <span key={fc.category} className="badge badge-blue">
                    {fc.category}: {fc.count}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="form-label" style={{ marginBottom: 8 }}>Recent Hindsight Retention Events</div>
            {data.recent_retentions.length === 0 ? (
              <div className="muted" style={{ fontSize: '0.84rem' }}>No retention operations recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data.recent_retentions.map((r) => (
                  <div key={r.retention_id} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <span className="mono" style={{ fontSize: '0.78rem' }}>{r.incident_id} • {r.event_type}</span>
                      <StatusBadge value={r.status} />
                    </div>
                    <div className="muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>{r.summary}</div>
                    {r.error_message && <div style={{ color: '#fca5a5', fontSize: '0.75rem', marginTop: 2 }}>{r.error_message}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><CheckCircle2 size={17} /> Critical Two-Incident Demo Quick-Start</h2>
          <button className="btn btn-sm" onClick={() => onNavigate('pipelines')}>Open Simulator</button>
        </div>
        <div className="muted" style={{ fontSize: '0.85rem' }}>
          Prove Hindsight learning end-to-end: (1) Trigger <strong>Demo Incident 1 (Customer ETL)</strong>, record a failed restart + successful mapping fix, and retain to Hindsight. (2) Trigger <strong>Demo Incident 2 (Orders ETL)</strong> and run <strong>Memory ON vs OFF</strong> to see PipelineMind recall the failed restart and recommend mapping inspection first.
        </div>
      </div>
    </>
  );
};
