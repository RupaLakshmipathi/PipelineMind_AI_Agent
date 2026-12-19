import React, { useState } from 'react';
import { CheckCircle2, Circle, Play, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import type { IncidentSummary } from '../types';
import { useToast } from './ToastProvider';

interface Props {
  incidents: IncidentSummary[];
  onOpenIncident: (incidentId: string) => void;
  onCompareIncident: (incidentId: string) => void;
  onRefresh: () => void;
}

export const DemoWalkthrough: React.FC<Props> = ({
  incidents,
  onOpenIncident,
  onCompareIncident,
  onRefresh,
}) => {
  const { pushToast } = useToast();
  const [busy, setBusy] = useState(false);

  const inc1 = incidents.find((i) => i.scenario_id === 'demo_incident_1_customer_schema');
  const inc2 = incidents.find((i) => i.scenario_id === 'demo_incident_2_orders_schema');

  const step1Done = Boolean(inc1);
  const step2Done = Boolean(inc1 && inc1.status === 'RESOLVED' && inc1.memory_retained);
  const step3Done = Boolean(inc2);
  const step4Done = Boolean(inc2 && inc2.status === 'RESOLVED');

  const steps = [
    {
      num: 1,
      title: 'Trigger Customer ETL (Incident 1)',
      done: step1Done,
      actionLabel: inc1 ? `Open ${inc1.incident_id}` : 'Trigger Demo 1',
      onClick: async () => {
        if (inc1) return onOpenIncident(inc1.incident_id);
        setBusy(true);
        try {
          const res = await api.triggerScenario('demo_incident_1_customer_schema');
          pushToast('info', `Triggered Customer ETL failure (${res.incident.incident_id}).`);
          onRefresh();
          onOpenIncident(res.incident.incident_id);
        } catch (err) {
          pushToast('error', err instanceof Error ? err.message : 'Failed to trigger Demo 1.');
        } finally {
          setBusy(false);
        }
      },
    },
    {
      num: 2,
      title: 'Teach Agent: Failed Restart + Mapping Fix + Retain',
      done: step2Done,
      actionLabel: inc1 ? 'Investigate & Resolve' : 'Needs Step 1',
      disabled: !inc1,
      onClick: () => inc1 && onOpenIncident(inc1.incident_id),
    },
    {
      num: 3,
      title: 'Trigger Orders ETL (Incident 2)',
      done: step3Done,
      actionLabel: inc2 ? `Open ${inc2.incident_id}` : 'Trigger Demo 2',
      onClick: async () => {
        if (inc2) return onOpenIncident(inc2.incident_id);
        setBusy(true);
        try {
          const res = await api.triggerScenario('demo_incident_2_orders_schema');
          pushToast('info', `Triggered Orders ETL failure (${res.incident.incident_id}).`);
          onRefresh();
          onOpenIncident(res.incident.incident_id);
        } catch (err) {
          pushToast('error', err instanceof Error ? err.message : 'Failed to trigger Demo 2.');
        } finally {
          setBusy(false);
        }
      },
    },
    {
      num: 4,
      title: 'Compare Memory OFF vs ON (Recall Lesson)',
      done: step4Done,
      actionLabel: inc2 ? 'Run Comparison' : 'Needs Step 3',
      disabled: !inc2,
      onClick: () => inc2 && onCompareIncident(inc2.incident_id),
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title"><Sparkles size={17} color="#60a5fa" /> Interactive Two-Incident Hindsight Walkthrough</h2>
          <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
            Step through the end-to-end proof: teach PipelineMind from Customer ETL, then prove Orders ETL recalls what failed and what worked.
          </div>
        </div>
        <span className="badge badge-blue">{completedCount} / 4 steps completed</span>
      </div>

      <div className="bar-track" style={{ marginBottom: 14 }}>
        <div className="bar-fill" style={{ width: `${(completedCount / 4) * 100}%` }} />
      </div>

      <div className="stepper">
        {steps.map((s) => (
          <div key={s.num} className={`step-pill ${s.done ? 'done' : ''}`} style={{ flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div className="row" style={{ gap: 6 }}>
              {s.done ? <CheckCircle2 size={15} color="#10b981" /> : <Circle size={15} />}
              <strong style={{ fontSize: '0.8rem' }}>Step {s.num}</strong>
            </div>
            <div style={{ fontSize: '0.78rem', lineHeight: 1.35 }}>{s.title}</div>
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginTop: 4, width: '100%' }}
              disabled={busy || s.disabled}
              onClick={s.onClick}
            >
              <Play size={12} /> {s.actionLabel}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
