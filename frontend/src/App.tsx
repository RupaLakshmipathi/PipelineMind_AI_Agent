import { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Command,
  FileSearch,
  GitCompare,
  History,
  LayoutDashboard,
  MessageSquare,
  Settings,
} from 'lucide-react';
import { api } from './api/client';
import { CommandPalette } from './components/CommandPalette';
import { useToast } from './components/ToastProvider';
import { BandCollaborationPage } from './pages/BandCollaborationPage';
import { DashboardPage } from './pages/DashboardPage';
import { IncidentDetailPage } from './pages/IncidentDetailPage';
import { IncidentsHistoryPage } from './pages/IncidentsHistoryPage';
import { InvestigatePage } from './pages/InvestigatePage';
import { MemoryComparisonPage } from './pages/MemoryComparisonPage';
import { MemoryInsightsPage } from './pages/MemoryInsightsPage';
import { PipelinesPage } from './pages/PipelinesPage';
import { SettingsPage } from './pages/SettingsPage';
import type { HealthResponse, MemoryMode } from './types';

type Tab =
  | 'dashboard'
  | 'pipelines'
  | 'investigate'
  | 'history'
  | 'detail'
  | 'compare'
  | 'insights'
  | 'band'
  | 'settings';

export function App() {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState<string>('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('');
  const [memoryMode, setMemoryMode] = useState<MemoryMode>('ON');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
  }, [tab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openIncident = (id: string) => {
    setSelectedIncidentId(id);
    setTab('detail');
  };

  const openCompare = (id: string) => {
    setSelectedIncidentId(id);
    setTab('compare');
  };

  const openFilteredHistory = (opts: { status?: string; category?: string }) => {
    setHistoryStatusFilter(opts.status || '');
    setHistoryCategoryFilter(opts.category || '');
    setTab('history');
  };

  const handleToggleMemory = (mode: MemoryMode) => {
    setMemoryMode(mode);
    pushToast(
      mode === 'ON' ? 'success' : 'warn',
      mode === 'ON'
        ? 'Hindsight Memory ON: future analyses will recall past incidents.'
        : 'Hindsight Memory OFF: baseline mode (current logs only).',
    );
  };

  const navItems: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'pipelines', label: 'Pipelines (Simulated)', icon: Activity },
    { id: 'investigate', label: 'Investigate Incident', icon: FileSearch },
    { id: 'history', label: 'Incident History', icon: History },
    { id: 'compare', label: 'Memory OFF vs ON', icon: GitCompare },
    { id: 'insights', label: 'Memory Insights', icon: Brain },
    { id: 'band', label: 'Band Collaboration', icon: MessageSquare },
    { id: 'settings', label: 'Settings & Status', icon: Settings },
  ];

  const pageTitle =
    tab === 'detail'
      ? `Incident Workspace • ${selectedIncidentId}`
      : navItems.find((n) => n.id === tab)?.label || 'PipelineMind AI';

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-title">
            <Brain size={20} color="#3b82f6" /> PipelineMind AI
          </div>
          <div className="brand-sub">Incident Memory Agent • Hindsight</div>
        </div>

        <nav aria-label="Primary" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id || (tab === 'detail' && item.id === 'history');
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                className={`nav-btn ${active ? 'active' : ''}`}
                onClick={() => {
                  if (item.id === 'history') {
                    setHistoryCategoryFilter('');
                    setHistoryStatusFilter('');
                  }
                  setTab(item.id);
                }}
              >
                <span className="nav-btn-inner">
                  <Icon size={16} />
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: 'auto', paddingTop: 14, borderTop: '1px solid var(--border)', fontSize: '0.76rem' }}>
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: '100%', justifyContent: 'space-between' }}
            onClick={() => setTab('settings')}
          >
            <span className="row" style={{ gap: 6 }}>
              <span className={`status-dot ${health?.hindsight?.available ? 'ok' : 'warn'}`} />
              Hindsight
            </span>
            <span className="muted">{health?.hindsight?.available ? 'Connected' : 'Offline'}</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <h1 className="page-title">{pageTitle}</h1>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              Remember what broke. Learn what fixed it. Stop debugging the same problem twice.
            </div>
          </div>

          <div className="row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open quick command palette"
            >
              <Command size={13} /> Quick Jump <span className="badge badge-muted mono">Ctrl+K</span>
            </button>

            <div className="segmented" role="group" aria-label="Hindsight Memory Mode">
              <button
                type="button"
                aria-pressed={memoryMode === 'ON'}
                className={`segmented-btn ${memoryMode === 'ON' ? 'on' : ''}`}
                onClick={() => handleToggleMemory('ON')}
              >
                <span className={`status-dot ${memoryMode === 'ON' ? 'ok' : ''}`} />
                Memory ON
              </button>
              <button
                type="button"
                aria-pressed={memoryMode === 'OFF'}
                className={`segmented-btn ${memoryMode === 'OFF' ? 'off' : ''}`}
                onClick={() => handleToggleMemory('OFF')}
              >
                <span className={`status-dot ${memoryMode === 'OFF' ? 'err' : ''}`} />
                Memory OFF
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="page-content" tabIndex={-1}>
          {tab === 'dashboard' && (
            <DashboardPage
              memoryMode={memoryMode}
              onOpenIncident={openIncident}
              onCompareIncident={openCompare}
              onFilterHistory={openFilteredHistory}
              onNavigate={(t) => setTab(t as Tab)}
            />
          )}
          {tab === 'pipelines' && <PipelinesPage onIncidentCreated={openIncident} />}
          {tab === 'investigate' && (
            <InvestigatePage memoryMode={memoryMode} onIncidentReady={openIncident} />
          )}
          {tab === 'history' && (
            <IncidentsHistoryPage
              initialStatus={historyStatusFilter}
              initialCategory={historyCategoryFilter}
              onOpenIncident={openIncident}
            />
          )}
          {tab === 'detail' && selectedIncidentId && (
            <IncidentDetailPage
              incidentId={selectedIncidentId}
              memoryMode={memoryMode}
              onBack={() => setTab('history')}
              onOpenIncident={openIncident}
              onCompareMemory={openCompare}
            />
          )}
          {tab === 'compare' && <MemoryComparisonPage initialIncidentId={selectedIncidentId} />}
          {tab === 'insights' && <MemoryInsightsPage onOpenIncident={openIncident} />}
          {tab === 'band' && <BandCollaborationPage onOpenIncident={openIncident} />}
          {tab === 'settings' && <SettingsPage />}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        memoryMode={memoryMode}
        onToggleMemory={handleToggleMemory}
        onNavigateTab={(t) => setTab(t as Tab)}
        onOpenIncident={openIncident}
      />
    </div>
  );
}

export default App;
