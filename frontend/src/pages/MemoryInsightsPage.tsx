import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Brain, RefreshCw, Search, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

interface Props {
  onOpenIncident?: (incidentId: string) => void;
}

const SAMPLE_REFLECT_QUERIES = [
  'What troubleshooting actions failed for schema mismatch incidents and what fixes succeeded?',
  'When did a previously working column mapping fix fail due to changed upstream conditions?',
  'Summarize verified resolutions across API rate limit and missing data incidents.',
];

export const MemoryInsightsPage: React.FC<Props> = ({ onOpenIncident }) => {
  const { pushToast } = useToast();
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getMemoryInsights>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reflectQuery, setReflectQuery] = useState(SAMPLE_REFLECT_QUERIES[0]);
  const [reflectResult, setReflectResult] = useState<string | null>(null);
  const [reflectError, setReflectError] = useState<string | null>(null);
  const [reflecting, setReflecting] = useState(false);
  const [retentionFilter, setRetentionFilter] = useState<'ALL' | 'RETAINED' | 'FAILED'>('ALL');
  const [memorySearch, setMemorySearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMemoryInsights();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load memory insights.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleReflect = async (e: React.FormEvent) => {
    e.preventDefault();
    setReflecting(true);
    setReflectError(null);
    setReflectResult(null);
    try {
      const res = await api.reflectMemory(reflectQuery);
      setReflectResult(res.text);
      pushToast('success', 'Hindsight reflect() synthesis completed.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Hindsight reflect failed.';
      setReflectError(msg);
      pushToast('error', msg);
    } finally {
      setReflecting(false);
    }
  };

  if (loading && !data) return <div className="card">Loading Hindsight memory insights...</div>;
  if (error || !data) {
    return (
      <div className="alert alert-error">
        <AlertTriangle size={18} />
        <div>{error || 'Unable to load insights'}</div>
      </div>
    );
  }

  const filteredLogs = data.retention_logs.filter(
    (l) => retentionFilter === 'ALL' || l.status === retentionFilter,
  );
  const filteredUnits = data.hindsight_memories.items.filter(
    (m) =>
      !memorySearch.trim() ||
      m.text.toLowerCase().includes(memorySearch.toLowerCase()) ||
      (m.document_id || '').toLowerCase().includes(memorySearch.toLowerCase()),
  );

  return (
    <>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Brain size={18} /> Hindsight Persistent Memory Status</h2>
          <button type="button" className="btn btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
        </div>

        {data.hindsight_health.available ? (
          <div className="alert alert-success">
            <div>
              <strong>Connected to Hindsight</strong> ({data.hindsight_health.base_url}) • Bank:{' '}
              <span className="mono">{data.hindsight_health.bank_id}</span> • Memories stored: {data.hindsight_memories.total}
            </div>
          </div>
        ) : (
          <div className="alert alert-error">
            <AlertTriangle size={18} />
            <div>
              <strong>Hindsight Service Unavailable:</strong> {data.hindsight_health.error || 'Connection refused'}
              <div style={{ fontSize: '0.8rem', marginTop: 4 }}>
                Relational database history below remains intact, but live Hindsight recall/reflect requires a running Hindsight server at <span className="mono">{data.hindsight_health.base_url}</span>.
              </div>
            </div>
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          <div className="form-label" style={{ marginBottom: 6 }}>Sample Reflection Queries</div>
          <div className="row" style={{ marginBottom: 10 }}>
            {SAMPLE_REFLECT_QUERIES.map((q) => (
              <button
                key={q}
                type="button"
                className={`chip-btn ${reflectQuery === q ? 'active' : ''}`}
                onClick={() => setReflectQuery(q)}
              >
                {q.slice(0, 56)}...
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleReflect} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            aria-label="Hindsight reflect query"
            className="input"
            style={{ flex: 1, minWidth: 260 }}
            value={reflectQuery}
            onChange={(e) => setReflectQuery(e.target.value)}
            placeholder="Ask Hindsight reflect() to synthesize lessons across past incidents..."
          />
          <button type="submit" className="btn btn-primary" disabled={reflecting || !data.hindsight_health.available}>
            <Sparkles size={14} /> {reflecting ? 'Reflecting...' : 'Run Hindsight Reflect'}
          </button>
        </form>
        {reflectError && <div className="alert alert-error" style={{ marginTop: 10 }}>{reflectError}</div>}
        {reflectResult && <div className="log-box" style={{ marginTop: 10 }}>{reflectResult}</div>}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Remembered Failed Attempts ({data.failed_attempts.length})</h3>
          </div>
          {data.failed_attempts.length === 0 ? (
            <div className="muted" style={{ fontSize: '0.84rem' }}>No failed attempts recorded yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.failed_attempts.map((a) => (
                <div
                  key={a.attempt_id}
                  style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.83rem', cursor: onOpenIncident ? 'pointer' : 'default' }}
                  onClick={() => onOpenIncident?.(a.incident_id)}
                >
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong>{a.action}</strong>
                    <div className="row">
                      <StatusBadge value="FAILED" />
                      {a.retained_in_hindsight && <StatusBadge value="RETAINED" />}
                    </div>
                  </div>
                  <div className="muted" style={{ marginTop: 4 }}>Incident <span className="mono">{a.incident_id}</span> • {a.notes || a.reason}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Verified Successful Fixes ({data.successful_fixes.length})</h3>
          </div>
          {data.successful_fixes.length === 0 ? (
            <div className="muted" style={{ fontSize: '0.84rem' }}>No verified fixes recorded yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.successful_fixes.map((r) => (
                <div
                  key={r.resolution_id}
                  style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.83rem', cursor: onOpenIncident ? 'pointer' : 'default' }}
                  onClick={() => onOpenIncident?.(r.incident_id)}
                >
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong>{r.fix_description}</strong>
                    <StatusBadge value={r.verification_status} />
                  </div>
                  <div className="muted" style={{ marginTop: 4 }}>Incident <span className="mono">{r.incident_id}</span> • Root cause: {r.root_cause}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Feedback & Knowledge Evolution ({data.feedback_history.length})</h3>
          </div>
          {data.feedback_history.length === 0 ? (
            <div className="muted" style={{ fontSize: '0.84rem' }}>No engineer feedback recorded yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.feedback_history.map((f) => (
                <div key={f.feedback_id} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.83rem' }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span><StatusBadge value={f.feedback_type} /> <StatusBadge value={f.outcome} /></span>
                    <button type="button" className="btn btn-sm mono" onClick={() => onOpenIncident?.(f.incident_id)}>
                      {f.incident_id}
                    </button>
                  </div>
                  <div className="muted" style={{ marginTop: 4 }}>Original: {f.original_recommendation}</div>
                  {f.correction && <div style={{ marginTop: 4 }}>Correction: {f.correction}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Hindsight Retention Audit Log ({filteredLogs.length})</h3>
            <div className="row">
              {(['ALL', 'RETAINED', 'FAILED'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`chip-btn ${retentionFilter === status ? 'active' : ''}`}
                  aria-pressed={retentionFilter === status}
                  onClick={() => setRetentionFilter(status)}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
          {filteredLogs.length === 0 ? (
            <div className="muted" style={{ fontSize: '0.84rem' }}>No retention calls match this filter.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredLogs.map((l) => (
                <div key={l.retention_id} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.82rem' }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="mono">{l.document_id}</span>
                    <StatusBadge value={l.status} />
                  </div>
                  <div className="muted" style={{ marginTop: 4 }}>{l.summary}</div>
                  {l.error_message && <div style={{ color: '#fca5a5', marginTop: 3 }}>{l.error_message}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {data.hindsight_memories.items.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Live Hindsight Memory Units ({filteredUnits.length})</h3>
            <div style={{ position: 'relative', minWidth: 220 }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: 10, color: 'var(--text-muted)' }} />
              <input
                type="search"
                aria-label="Filter memory units"
                className="input"
                style={{ paddingLeft: 28, paddingTop: 5, paddingBottom: 5, fontSize: '0.8rem' }}
                placeholder="Filter memory text..."
                value={memorySearch}
                onChange={(e) => setMemorySearch(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredUnits.map((m) => (
              <div key={m.id} className="log-box mono" style={{ maxHeight: 140 }}>
                [{m.type}] doc={m.document_id || 'n/a'} | {m.text}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
