import React, { useEffect, useRef, useState } from 'react';
import { Command, Search, X } from 'lucide-react';
import { api } from '../api/client';
import type { IncidentSummary, MemoryMode } from '../types';
import { StatusBadge } from './StatusBadge';

interface Props {
  open: boolean;
  onClose: () => void;
  memoryMode: MemoryMode;
  onToggleMemory: (mode: MemoryMode) => void;
  onNavigateTab: (tab: string) => void;
  onOpenIncident: (incidentId: string) => void;
}

export const CommandPalette: React.FC<Props> = ({
  open,
  onClose,
  memoryMode,
  onToggleMemory,
  onNavigateTab,
  onOpenIncident,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [query, setQuery] = useState('');
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
      api.listIncidents().then(setIncidents).catch(() => {});
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const pages = [
    { id: 'dashboard', label: 'Go to Dashboard' },
    { id: 'pipelines', label: 'Go to Pipelines (Simulated)' },
    { id: 'investigate', label: 'Submit or Upload New Incident' },
    { id: 'history', label: 'Browse Incident History' },
    { id: 'compare', label: 'Compare Memory OFF vs ON' },
    { id: 'insights', label: 'Inspect Hindsight Memory Insights' },
    { id: 'band', label: 'Open Band Collaboration' },
    { id: 'settings', label: 'Check Settings & Integration Status' },
  ].filter((p) => p.label.toLowerCase().includes(query.toLowerCase()));

  const matchedIncidents = incidents
    .filter(
      (i) =>
        !query ||
        i.incident_id.toLowerCase().includes(query.toLowerCase()) ||
        i.pipeline_name.toLowerCase().includes(query.toLowerCase()) ||
        i.title.toLowerCase().includes(query.toLowerCase()) ||
        i.failure_category.toLowerCase().includes(query.toLowerCase()),
    )
    .slice(0, 6);

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby="cmd-palette-title"
      onClose={onClose}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        ) {
          onClose();
        }
      }}
    >
      <div style={{ padding: 16, borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <h1 id="cmd-palette-title" style={{ margin: 0, fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Command size={16} /> Quick Command & Incident Jump
        </h1>
        <button type="button" className="btn btn-sm" aria-label="Close command palette" onClick={onClose}>
          <X size={14} /> Esc
        </button>
      </div>

      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '65vh', overflowY: 'auto' }}>
        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 11, top: 11, color: 'var(--text-muted)' }} />
          <input
            autoFocus
            type="search"
            aria-label="Search commands or incidents"
            className="input"
            style={{ paddingLeft: 34 }}
            placeholder="Search incident ID, pipeline name, category, or screen..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="muted" style={{ fontSize: '0.8rem' }}>Quick Action:</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              onToggleMemory(memoryMode === 'ON' ? 'OFF' : 'ON');
              onClose();
            }}
          >
            Switch Hindsight Memory to {memoryMode === 'ON' ? 'OFF' : 'ON'}
          </button>
        </div>

        <div>
          <div className="form-label" style={{ marginBottom: 6 }}>Navigation</div>
          <div className="row">
            {pages.map((p) => (
              <button
                key={p.id}
                type="button"
                className="chip-btn"
                onClick={() => {
                  onNavigateTab(p.id);
                  onClose();
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="form-label" style={{ marginBottom: 6 }}>Recent / Matching Incidents ({matchedIncidents.length})</div>
          {matchedIncidents.length === 0 ? (
            <div className="muted" style={{ fontSize: '0.83rem' }}>No matching incidents yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {matchedIncidents.map((inc) => (
                <button
                  key={inc.incident_id}
                  type="button"
                  className="nav-btn"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                  onClick={() => {
                    onOpenIncident(inc.incident_id);
                    onClose();
                  }}
                >
                  <span className="nav-btn-inner">
                    <span className="mono">{inc.incident_id}</span>
                    <span>{inc.pipeline_name} — {inc.title}</span>
                  </span>
                  <StatusBadge value={inc.status} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
};
