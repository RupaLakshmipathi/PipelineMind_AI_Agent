import { useState } from 'react';
import {
  Activity,
  Brain,
  FileSearch,
  GitCompare,
  History,
  LayoutDashboard,
  MessageSquare,
  Settings,
} from 'lucide-react';
import type { MemoryMode } from './types';
import { DashboardPage } from './pages/DashboardPage';
import { PipelinesPage } from './pages/PipelinesPage';
import { InvestigatePage } from './pages/InvestigatePage';
import { IncidentsHistoryPage } from './pages/IncidentsHistoryPage';
import { IncidentDetailPage } from './pages/IncidentDetailPage';
import { MemoryComparisonPage } from './pages/MemoryComparisonPage';
import { MemoryInsightsPage } from './pages/MemoryInsightsPage';
import { BandCollaborationPage } from './pages/BandCollaborationPage';
import { SettingsPage } from './pages/SettingsPage';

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
  const [tab, setTab] = useState<Tab>('dashboard');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');
  const [memoryMode, setMemoryMode] = useState<MemoryMode>('ON');

  const openIncident = (id: string) => {
    setSelectedIncidentId(id);
    setTab('detail');
  };

  const openCompare = (id: string) => {
    setSelectedIncidentId(id);
    setTab('compare');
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

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-title">
            <Brain size={20} color="#3b82f6" /> PipelineMind AI
          </div>
          <div className="brand-sub">Incident Memory Agent • Hindsight</div>
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id || (tab === 'detail' && item.id === 'history');
          return (
            <button
              key={item.id}
              className={`nav-btn ${active ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={16} />
              {item.label}
            </button>
          );
        })}
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <strong style={{ fontSize: '0.98rem' }}>
              {tab === 'detail' ? `Incident Workspace • ${selectedIncidentId}` : navItems.find((n) => n.id === tab)?.label}
            </strong>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              Remember what broke. Learn what fixed it. Stop debugging the same problem twice.
            </div>
          </div>

          <div className="row">
            <span className="muted" style={{ fontSize: '0.8rem' }}>Hindsight Memory:</span>
            <button
              className={`btn btn-sm ${memoryMode === 'ON' ? 'btn-success' : ''}`}
              onClick={() => setMemoryMode('ON')}
            >
              Memory ON
            </button>
            <button
              className={`btn btn-sm ${memoryMode === 'OFF' ? 'btn-danger' : ''}`}
              onClick={() => setMemoryMode('OFF')}
            >
              Memory OFF
            </button>
          </div>
        </header>

        <main className="page-content">
          {tab === 'dashboard' && (
            <DashboardPage
              memoryMode={memoryMode}
              onOpenIncident={openIncident}
              onNavigate={(t) => setTab(t as Tab)}
            />
          )}
          {tab === 'pipelines' && <PipelinesPage onIncidentCreated={openIncident} />}
          {tab === 'investigate' && (
            <InvestigatePage memoryMode={memoryMode} onIncidentReady={openIncident} />
          )}
          {tab === 'history' && <IncidentsHistoryPage onOpenIncident={openIncident} />}
          {tab === 'detail' && selectedIncidentId && (
            <IncidentDetailPage
              incidentId={selectedIncidentId}
              memoryMode={memoryMode}
              onBack={() => setTab('history')}
              onCompareMemory={openCompare}
            />
          )}
          {tab === 'compare' && <MemoryComparisonPage initialIncidentId={selectedIncidentId} />}
          {tab === 'insights' && <MemoryInsightsPage />}
          {tab === 'band' && <BandCollaborationPage onOpenIncident={openIncident} />}
          {tab === 'settings' && <SettingsPage />}
        </main>
      </div>
    </div>
  );
}

export default App;
