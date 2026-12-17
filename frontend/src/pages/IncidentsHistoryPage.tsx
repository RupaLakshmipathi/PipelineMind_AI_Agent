import React, { useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type { IncidentSummary } from '../types';

interface Props {
  onOpenIncident: (id: string) => void;
}

export const IncidentsHistoryPage: React.FC<Props> = ({ onOpenIncident }) => {
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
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
  };

  useEffect(() => {
    load();
  }, [statusFilter, categoryFilter]);

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title"><History size={18} /> Incident History</h2>
        <div className="row">
          <select className="select" style={{ width: 160 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="INVESTIGATING">INVESTIGATING</option>
            <option value="RESOLVED">RESOLVED</option>
          </select>
          <select className="select" style={{ width: 200 }} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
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
          <button className="btn btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
        </div>
      </div>

      {loading ? (
        <div>Loading incidents...</div>
      ) : incidents.length === 0 ? (
        <div className="muted">No incidents match the selected filters.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Incident ID</th>
                <th>Title & Error</th>
                <th>Pipeline</th>
                <th>Category</th>
                <th>Status</th>
                <th>Hindsight</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((inc) => (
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
