import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Brain, Database, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { DemoWalkthrough } from '../components/DemoWalkthrough';
import { StatusBadge } from '../components/StatusBadge';
import type { DashboardResponse, MemoryMode } from '../types';

interface Props {
  memoryMode: MemoryMode;
  onOpenIncident: (incidentId: string) => void;
  onCompareIncident: (incidentId: string) => void;
  onFilterHistory: (opts: { status?: string; category?: string }) => void;
  onNavigate: (tab: string) => void;
}

export const DashboardPage: React.FC<Props> = ({
  memoryMode,
  onOpenIncident,
  onCompareIncident,
  onFilterHistory,
  onNavigate,
}) => {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);

  const load = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      api.getDashboard().then(setData).catch(() => {});
    }, 15000);
    return () => window.clearInterval(timer);
  }, [autoRefresh]);

  if (loading && !data) {
    return (
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>Loading live dashboard metrics from backend...</div>
        <div className="skeleton" style={{ width: '60%' }} />
        <div className="skeleton" style={{ width: '85%' }} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="alert alert-error">
        <AlertTriangle size={18} />
        <div>
          <strong>Dashboard Error:</strong> {error || 'Unknown error'}
          <div style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-sm" onClick={load}>Retry</button>
          </div>
        </div>
      </div>
    );
  }

  const maxCategoryCount = Math.max(1, ...data.failure_categories.map((c) => c.count));

  return (
    <>
      {!data.hindsight_status.available && (
        <div className="alert alert-warn">
          <AlertTriangle size={18} />
          <div style={{ flex: 1 }}>
            <strong>Hindsight Service Unavailable:</strong> {data.hindsight_status.error || 'Cannot reach Hindsight server.'}
            <div className="muted" style={{ fontSize: '0.8rem', marginTop: 2 }}>
              Database incident tracking continues normally, but Hindsight recall/retain operations will report an error until Hindsight is running.
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('settings')}>Check Status</button>
        </div>
      )}

      <div className="grid-4">
        <button
          type="button"
          className="card card-interactive"
          style={{ textAlign: 'left', color: 'inherit' }}
          onClick={() => onFilterHistory({})}
        >
          <div className="stat-label">Total Incidents (DB)</div>
          <div className="stat-value">{data.incidents.total}</div>
          <div className="row" style={{ fontSize: '0.78rem' }}>
            <StatusBadge value={`OPEN: ${data.incidents.open}`} />
            <StatusBadge value={`RESOLVED: ${data.incidents.resolved}`} />
          </div>
        </button>

        <button
          type="button"
          className="card card-interactive"
          style={{ textAlign: 'left', color: 'inherit' }}
          onClick={() => onNavigate('insights')}
        >
          <div className="stat-label">Retained in Hindsight</div>
          <div className="stat-value">{data.incidents.retained_in_hindsight}</div>
          <div className="muted" style={{ fontSize: '0.78rem' }}>
            Bank: <span className="mono">{data.hindsight_status.bank_id}</span>
          </div>
        </button>

        <button
          type="button"
          className="card card-interactive"
          style={{ textAlign: 'left', color: 'inherit' }}
          onClick={() => onNavigate('pipelines')}
        >
          <div className="stat-label">Pipelines <StatusBadge value="SIMULATED" /></div>
          <div className="stat-value">{data.pipelines_simulated.total_pipelines}</div>
          <div className="row" style={{ fontSize: '0.78rem' }}>
            <span style={{ color: '#6ee7b7' }}>Success runs: {data.pipelines_simulated.successful_runs}</span>
            <span style={{ color: '#fca5a5' }}>Failed: {data.pipelines_simulated.failed_runs}</span>
          </div>
        </button>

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

      <DemoWalkthrough
        incidents={data.recent_incidents}
        onOpenIncident={onOpenIncident}
        onCompareIncident={onCompareIncident}
        onRefresh={load}
      />

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Activity size={17} /> Recent Pipeline Incidents</h2>
            <div className="row">
              <button
                type="button"
                className={`chip-btn ${autoRefresh ? 'active' : ''}`}
                aria-pressed={autoRefresh}
                onClick={() => setAutoRefresh((v) => !v)}
              >
                Live Poll {autoRefresh ? 'ON' : 'OFF'}
              </button>
              <button type="button" className="btn btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('investigate')}>New Incident</button>
            </div>
          </div>
          {data.recent_incidents.length === 0 ? (
            <div className="muted" style={{ fontSize: '0.86rem' }}>
              No incidents recorded yet. Use the <strong>Walkthrough</strong> above or open <strong>Investigate</strong> to submit or simulate an incident!
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Pipeline</th>
                    <th scope="col">Category</th>
                    <th scope="col">Status</th>
                    <th scope="col">Memory</th>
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
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('insights')}><Brain size={13} /> Memory Insights</button>
          </div>

          <div style={{ marginBottom: 16 }}>
            <div className="form-label" style={{ marginBottom: 8 }}>Common Failure Categories (Click to Filter)</div>
            {data.failure_categories.length === 0 ? (
              <div className="muted" style={{ fontSize: '0.84rem' }}>No classified incidents yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data.failure_categories.map((fc) => (
                  <button
                    key={fc.category}
                    type="button"
                    style={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding: '8px 10px',
                      color: 'inherit',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                    onClick={() => onFilterHistory({ category: fc.category })}
                  >
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 5, fontSize: '0.8rem' }}>
                      <span className="mono">{fc.category}</span>
                      <strong>{fc.count}</strong>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${(fc.count / maxCategoryCount) * 100}%` }} />
                    </div>
                  </button>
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
                  <div
                    key={r.retention_id}
                    style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', cursor: 'pointer' }}
                    onClick={() => onOpenIncident(r.incident_id)}
                  >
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
    </>
  );
};
