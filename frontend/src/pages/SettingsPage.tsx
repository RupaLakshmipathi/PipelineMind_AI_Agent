import React, { useEffect, useState } from 'react';
import { RefreshCw, Settings, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type { HealthResponse } from '../types';

export const SettingsPage: React.FC = () => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getHealth();
      setHealth(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend /api/health.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Settings size={18} /> Settings & Integration Status</h2>
          <button className="btn btn-sm" onClick={load} disabled={loading}><RefreshCw size={13} /> Refresh Health</button>
        </div>

        <div className="alert alert-info" style={{ marginBottom: 16 }}>
          <ShieldCheck size={18} />
          <div>
            All API keys and tokens are loaded strictly from backend environment variables (<span className="mono">.env</span>) and are never exposed to the browser or committed to Git.
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {loading && <div>Checking live integration statuses...</div>}

        {health && (
          <div className="grid-2">
            <div className="card" style={{ background: 'var(--surface-2)' }}>
              <div className="card-header">
                <h3 className="card-title">FastAPI Backend & Database</h3>
                <StatusBadge value={health.database.available ? 'HEALTHY' : 'ERROR'} />
              </div>
              <div style={{ fontSize: '0.85rem' }}>
                <div><strong>Status:</strong> {health.status} ({health.environment})</div>
                <div><strong>Database Dialect:</strong> <span className="mono">{health.database.dialect}</span></div>
                {health.database.error && <div style={{ color: '#fca5a5', marginTop: 4 }}>{health.database.error}</div>}
              </div>
            </div>

            <div className="card" style={{ background: 'var(--surface-2)' }}>
              <div className="card-header">
                <h3 className="card-title">Hindsight Persistent Memory</h3>
                <StatusBadge value={health.hindsight.available ? 'HEALTHY' : 'FAILED'} />
              </div>
              <div style={{ fontSize: '0.85rem' }}>
                <div><strong>Base URL:</strong> <span className="mono">{health.hindsight.base_url}</span></div>
                <div><strong>Memory Bank:</strong> <span className="mono">{health.hindsight.bank_id}</span></div>
                {health.hindsight.version && <div><strong>API Version:</strong> <span className="mono">{health.hindsight.version}</span></div>}
                {health.hindsight.error && <div style={{ color: '#fca5a5', marginTop: 4 }}>{health.hindsight.error}</div>}
              </div>
            </div>

            <div className="card" style={{ background: 'var(--surface-2)' }}>
              <div className="card-header">
                <h3 className="card-title">LLM Provider</h3>
                <StatusBadge value={health.llm.available ? 'HEALTHY' : 'UNCONFIGURED'} />
              </div>
              <div style={{ fontSize: '0.85rem' }}>
                <div><strong>Provider / Model:</strong> <span className="mono">{health.llm.provider} / {health.llm.model}</span></div>
                <div><strong>Evidence Heuristic Fallback:</strong> {health.llm.fallback_enabled ? 'Enabled (clearly labeled)' : 'Disabled'}</div>
                {health.llm.error && <div style={{ color: '#fcd34d', marginTop: 4 }}>{health.llm.error}</div>}
              </div>
            </div>

            <div className="card" style={{ background: 'var(--surface-2)' }}>
              <div className="card-header">
                <h3 className="card-title">Band AI Desktop & SDK</h3>
                <StatusBadge value={health.band.connected ? 'HEALTHY' : 'UNCONFIGURED'} />
              </div>
              <div style={{ fontSize: '0.85rem' }}>
                <div><strong>SDK Installed:</strong> {health.band.sdk_installed ? 'Yes (band-sdk)' : 'No'}</div>
                <div><strong>Base URL:</strong> <span className="mono">{health.band.base_url}</span></div>
                {health.band.error && <div style={{ color: '#fcd34d', marginTop: 4 }}>{health.band.error}</div>}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
