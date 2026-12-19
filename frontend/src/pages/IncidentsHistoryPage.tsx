import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpDown, History, RefreshCw, Search, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';
import type { IncidentSummary } from '../types';

interface Props {
  initialStatus?: string;
  initialCategory?: string;
  onOpenIncident: (id: string) => void;
}

export const IncidentsHistoryPage: React.FC<Props> = ({
  initialStatus = '',
  initialCategory = '',
  onOpenIncident,
}) => {
  const { pushToast } = useToast();
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyRetained, setOnlyRetained] = useState(false);
  const [sortAsc, setSortAsc] = useState(false);
  const [loading, setLoading] = useState(true);
  const [analysingId, setAnalysingId] = useState<string | null>(null);

  useEffect(() => {
    setStatusFilter(initialStatus);
  }, [initialStatus]);

  useEffect(() => {
    setCategoryFilter(initialCategory);
  }, [initialCategory]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listIncidents({
        status: statusFilter || undefined,
        category: categoryFilter || undefined,
      });
      setIncidents(res);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleQuickAnalyse = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setAnalysingId(id);
    try {
      const rec = await api.analyseIncident(id, 'ON');
      pushToast(
        rec.memory_retrieved ? 'success' : 'info',
        rec.memory_retrieved
          ? `Analysed ${id} with Hindsight (${rec.evidence_references.join(', ')}).`
          : `Analysed ${id} (Memory ON).`,
      );
      onOpenIncident(id);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Quick analysis failed.');
    } finally {
      setAnalysingId(null);
    }
  };

  const filtered = incidents
    .filter((inc) => {
      if (onlyRetained && !inc.memory_retained) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        inc.incident_id.toLowerCase().includes(q) ||
        inc.pipeline_name.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.error_message.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const tA = new Date(a.created_at).getTime();
      const tB = new Date(b.created_at).getTime();
      return sortAsc ? tA - tB : tB - tA;
    });

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title"><History size={18} /> Incident History ({filtered.length})</h2>
        <div className="row">
          <div style={{ position: 'relative', minWidth: 210 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
            <input
              type="search"
              aria-label="Search incidents"
              className="input"
              style={{ paddingLeft: 30, paddingTop: 6, paddingBottom: 6, fontSize: '0.82rem' }}
              placeholder="Search ID, pipeline, error..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <select aria-label="Filter by status" className="select" style={{ width: 150 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="INVESTIGATING">INVESTIGATING</option>
            <option value="RESOLVED">RESOLVED</option>
          </select>
          <select aria-label="Filter by category" className="select" style={{ width: 185 }} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="">All Categories</option>
            <option value="SCHEMA_MISMATCH">SCHEMA_MISMATCH</option>
            <option value="MISSING_DATA">MISSING_DATA</option>
            <option value="API_FAILURE">API_FAILURE</option>
            <option value="DATABASE_CONNECTION">DATABASE_CONNECTION</option>
            <option value="TRANSFORMATION_ERROR">TRANSFORMATION_ERROR</option>
            <option value="PERMISSION_ERROR">PERMISSION_ERROR</option>
            <option value="DEPENDENCY_FAILURE">DEPENDENCY_FAILURE</option>
            <option value="UNKNOWN">UNKNOWN</option>
          </select>
          <button
            type="button"
            className={`chip-btn ${onlyRetained ? 'active' : ''}`}
            aria-pressed={onlyRetained}
            onClick={() => setOnlyRetained((v) => !v)}
          >
            Retained Only
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setSortAsc((v) => !v)}>
            <ArrowUpDown size={13} /> {sortAsc ? 'Oldest' : 'Newest'}
          </button>
          <button type="button" className="btn btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
        </div>
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: 40 }} />
      ) : filtered.length === 0 ? (
        <div className="muted">No incidents match the selected filters.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Incident ID</th>
                <th scope="col">Title & Error</th>
                <th scope="col">Pipeline</th>
                <th scope="col">Category</th>
                <th scope="col">Status</th>
                <th scope="col">Hindsight</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inc) => (
                <tr key={inc.incident_id} style={{ cursor: 'pointer' }} onClick={() => onOpenIncident(inc.incident_id)}>
                  <td className="mono">
                    {inc.incident_id}
                    {inc.is_simulated && <div style={{ marginTop: 4 }}><StatusBadge value="SIMULATED" /></div>}
                  </td>
                  <td>
                    <strong>{inc.title}</strong>
                    <div className="mono muted" style={{ fontSize: '0.76rem', marginTop: 2 }}>{inc.error_message}</div>
                  </td>
                  <td>{inc.pipeline_name}</td>
                  <td><StatusBadge value={inc.failure_category} /></td>
                  <td><StatusBadge value={inc.status} /></td>
                  <td>{inc.memory_retained ? <StatusBadge value="RETAINED" /> : <span className="muted">Pending</span>}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={analysingId === inc.incident_id}
                      onClick={(e) => handleQuickAnalyse(e, inc.incident_id)}
                    >
                      <Sparkles size={12} />
                      {analysingId === inc.incident_id ? '...' : 'Analyse'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
