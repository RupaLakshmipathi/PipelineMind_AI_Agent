import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Database,
  MessageSquarePlus,
  Play,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type { IncidentDetail, MemoryMode, Scenario } from '../types';

interface Props {
  incidentId: string;
  memoryMode: MemoryMode;
  onBack: () => void;
  onCompareMemory: (incidentId: string) => void;
}

export const IncidentDetailPage: React.FC<Props> = ({
  incidentId,
  memoryMode,
  onBack,
  onCompareMemory,
}) => {
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'warn'; text: string } | null>(null);

  // Attempt form
  const [attAction, setAttAction] = useState('');
  const [attReason, setAttReason] = useState('');
  const [attResult, setAttResult] = useState<'FAILED' | 'SUCCESS' | 'PARTIAL' | 'INCONCLUSIVE'>('FAILED');
  const [attNotes, setAttNotes] = useState('');

  // Resolution form
  const [rootCause, setRootCause] = useState('');
  const [fixDesc, setFixDesc] = useState('');
  const [verifStatus, setVerifStatus] = useState<'ENGINEER_VERIFIED' | 'TEST_VERIFIED' | 'UNVERIFIED'>('ENGINEER_VERIFIED');
  const [resOutcome, setResOutcome] = useState<'SUCCESS' | 'PARTIAL' | 'FAILED'>('SUCCESS');
  const [resNotes, setResNotes] = useState('');

  // Feedback form
  const [fbType, setFbType] = useState<'ACCEPT' | 'REJECT' | 'CORRECTION' | 'NEEDS_MORE_EVIDENCE'>('ACCEPT');
  const [fbCorrection, setFbCorrection] = useState('');
  const [fbOutcome, setFbOutcome] = useState<'SUCCESS' | 'FAILED' | 'PARTIAL' | 'PENDING_VERIFICATION'>('SUCCESS');
  const [fbNotes, setFbNotes] = useState('');

  // Simulator human approval
  const [humanApproved, setHumanApproved] = useState(false);
  const [simResultLog, setSimResultLog] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [inc, scRes] = await Promise.all([api.getIncident(incidentId), api.listScenarios()]);
      setIncident(inc);
      setScenarios(scRes.scenarios);
      if (inc.root_cause && !rootCause) {
        setRootCause(inc.root_cause);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load incident.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [incidentId]);

  const handleAnalyse = async (mode: MemoryMode) => {
    setBusy('analyse');
    setBanner(null);
    try {
      const rec = await api.analyseIncident(incidentId, mode);
      if (rec.memory_error) {
        setBanner({ type: 'warn', text: `Analysis completed, but Hindsight recall failed: ${rec.memory_error}` });
      } else if (rec.memory_retrieved) {
        setBanner({ type: 'success', text: `Analysis completed with Hindsight memory (${rec.evidence_references.join(', ')}).` });
      } else {
        setBanner({ type: 'success', text: `Analysis completed in Memory ${mode} mode.` });
      }
      await load();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Analysis failed.' });
    } finally {
      setBusy(null);
    }
  };

  const handleRecordAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('attempt');
    setBanner(null);
    try {
      const res = await api.recordAttempt(incidentId, {
        action: attAction,
        reason: attReason,
        result: attResult,
        notes: attNotes,
        retain_to_memory: true,
      });
      setAttAction('');
      setAttReason('');
      setAttNotes('');
      setBanner({
        type: res.retained_in_hindsight ? 'success' : 'warn',
        text: res.retained_in_hindsight
          ? `Attempt ${res.attempt_id} (${res.result}) saved and retained in Hindsight.`
          : `Attempt ${res.attempt_id} saved to DB, but Hindsight retention failed (check Settings / Memory Insights).`,
      });
      await load();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to record attempt.' });
    } finally {
      setBusy(null);
    }
  };

  const handleRecordResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('resolution');
    setBanner(null);
    try {
      const res = await api.recordResolution(incidentId, {
        root_cause: rootCause,
        fix_description: fixDesc,
        verification_status: verifStatus,
        outcome: resOutcome,
        supporting_notes: resNotes,
        retain_to_memory: true,
      });
      setFixDesc('');
      setResNotes('');
      setBanner({
        type: res.retained_in_hindsight ? 'success' : 'warn',
        text: res.retained_in_hindsight
          ? `Resolution ${res.resolution_id} recorded and retained in Hindsight.`
          : `Resolution saved to DB, but Hindsight retention failed.`,
      });
      await load();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to record resolution.' });
    } finally {
      setBusy(null);
    }
  };

  const handleSubmitFeedback = async (recId: string, e: React.FormEvent) => {
    e.preventDefault();
    setBusy('feedback');
    setBanner(null);
    try {
      const fb = await api.submitFeedback(recId, {
        feedback_type: fbType,
        correction: fbCorrection,
        outcome: fbOutcome,
        notes: fbNotes,
        retain_to_memory: true,
      });
      setFbCorrection('');
      setFbNotes('');
      setBanner({
        type: fb.retained_in_hindsight ? 'success' : 'warn',
        text: fb.retained_in_hindsight
          ? `Feedback ${fb.feedback_id} recorded and retained in Hindsight.`
          : `Feedback ${fb.feedback_id} saved to DB; Hindsight retention failed.`,
      });
      await load();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Feedback failed.' });
    } finally {
      setBusy(null);
    }
  };

  const handleRetainFull = async () => {
    setBusy('retain');
    setBanner(null);
    try {
      const res = await api.retainIncident(incidentId);
      setBanner({ type: 'success', text: `Full incident experience retained in Hindsight (doc: ${res.document_id}).` });
      await load();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Hindsight retention failed.' });
    } finally {
      setBusy(null);
    }
  };

  const handleSimAction = async (pipelineId: string, scenarioId: string, actionId: string, label: string) => {
    setBusy(`sim-${actionId}`);
    setBanner(null);
    try {
      const res = await api.runPipelineAction(
        pipelineId,
        { action_id: actionId, human_approved: humanApproved },
        { scenario_id: scenarioId, incident_id: incidentId },
      );
      setSimResultLog(res.log_output);
      // Automatically log the simulated attempt so the engineer doesn't lose the trace
      await api.recordAttempt(incidentId, {
        action: label,
        reason: 'Executed in controlled ETL simulator with human approval',
        result: res.status === 'SUCCESS' ? 'SUCCESS' : 'FAILED',
        notes: res.error_message || 'Simulated pipeline completed cleanly.',
        retain_to_memory: true,
      });
      setBanner({
        type: res.status === 'SUCCESS' ? 'success' : 'warn',
        text: `Simulator action '${actionId}' finished with ${res.status} and recorded attempt.`,
      });
      await load();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Simulator action failed.' });
    } finally {
      setBusy(null);
    }
  };

  if (loading || !incident) {
    return <div className="card">Loading incident workspace...</div>;
  }

  const latestRec = incident.recommendations[0] || null;
  const matchedScenario = incident.scenario_id ? scenarios.find((s) => s.scenario_id === incident.scenario_id) : undefined;

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="row">
          <button className="btn btn-sm" onClick={onBack}><ArrowLeft size={14} /> Back</button>
          <span className="mono" style={{ fontWeight: 700, fontSize: '1.05rem' }}>{incident.incident_id}</span>
          <StatusBadge value={incident.status} />
          <StatusBadge value={incident.failure_category} />
          {incident.is_simulated && <StatusBadge value="SIMULATED" />}
          {incident.memory_retained && <StatusBadge value="RETAINED" />}
        </div>
        <div className="row">
          <button className="btn btn-sm" onClick={() => onCompareMemory(incident.incident_id)}>
            Compare Memory OFF vs ON
          </button>
          <button className="btn btn-sm" disabled={busy !== null} onClick={() => handleAnalyse('OFF')}>
            Analyse (Memory OFF)
          </button>
          <button className="btn btn-primary btn-sm" disabled={busy !== null} onClick={() => handleAnalyse(memoryMode)}>
            <Sparkles size={13} />
            {busy === 'analyse' ? 'Analysing...' : `Analyse (Memory ${memoryMode})`}
          </button>
          <button className="btn btn-success btn-sm" disabled={busy !== null} onClick={handleRetainFull}>
            <Database size={13} />
            {busy === 'retain' ? 'Retaining...' : 'Retain to Hindsight'}
          </button>
        </div>
      </div>

      {banner && (
        <div className={`alert ${banner.type === 'success' ? 'alert-success' : banner.type === 'warn' ? 'alert-warn' : 'alert-error'}`}>
          <AlertTriangle size={17} />
          <div>{banner.text}</div>
        </div>
      )}

      {/* Incident Overview & Logs */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{incident.title}</h2>
            <StatusBadge value={`Confidence: ${incident.classification_confidence}`} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.86rem' }}>
            <div><strong>Pipeline:</strong> {incident.pipeline_name} (<span className="mono">{incident.pipeline_id}</span> • {incident.pipeline_type} • {incident.environment})</div>
            {(incident.source_system || incident.destination_system) && (
              <div><strong>Flow:</strong> <span className="mono">{incident.source_system || '?'} → {incident.destination_system || '?'}</span></div>
            )}
            <div><strong>Error:</strong> <span className="mono" style={{ color: '#fca5a5' }}>{incident.error_message}</span></div>
            <div><strong>Classification Reasoning:</strong> <span className="muted">{incident.classification_explanation}</span></div>
            {incident.investigation_summary && (
              <div><strong>Investigation Summary:</strong> <span className="muted">{incident.investigation_summary}</span></div>
            )}
            {incident.root_cause && (
              <div><strong>Recorded Root Cause:</strong> <span style={{ color: '#6ee7b7' }}>{incident.root_cause}</span></div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Execution Logs {incident.log_filename ? `(${incident.log_filename})` : ''}</h2>
            <span className="badge badge-muted">Untrusted Input (Sanitized)</span>
          </div>
          <div className="log-box">{incident.log_content || incident.error_message}</div>
        </div>
      </div>

      {/* Latest AI Troubleshooting Result */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Brain size={18} /> AI Troubleshooting Recommendation</h2>
          {latestRec && (
            <div className="row">
              <StatusBadge value={`Memory ${latestRec.memory_mode}`} />
              <StatusBadge value={`Confidence: ${latestRec.confidence}`} />
              <span className="badge badge-muted">{latestRec.analysis_source}</span>
            </div>
          )}
        </div>

        {!latestRec ? (
          <div className="muted">
            No recommendation generated yet. Click <strong>Analyse (Memory {memoryMode})</strong> above to investigate with Hindsight.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {latestRec.memory_retrieved ? (
              <div className="alert alert-success">
                <CheckCircle2 size={18} />
                <div>
                  <strong>Hindsight Memory Retrieved & Applied:</strong> Referenced historical incident(s):{' '}
                  <span className="mono">{latestRec.evidence_references.join(', ')}</span>
                </div>
              </div>
            ) : latestRec.memory_error ? (
              <div className="alert alert-error">
                <AlertTriangle size={18} />
                <div>
                  <strong>Hindsight Retrieval Failed:</strong> {latestRec.memory_error}
                </div>
              </div>
            ) : (
              <div className="alert alert-info">
                <Brain size={18} />
                <div>
                  {latestRec.memory_mode === 'OFF'
                    ? 'Memory OFF mode: Hindsight recall was disabled for this recommendation.'
                    : 'No matching historical incidents were found in Hindsight for this failure yet.'}
                </div>
              </div>
            )}

            {latestRec.changed_condition_detected && (
              <div className="alert alert-warn">
                <ShieldAlert size={18} />
                <div>
                  <strong>Changed Condition / Knowledge Evolution Alert:</strong> {latestRec.changed_condition_notes}
                </div>
              </div>
            )}

            <div style={{ padding: 14, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div className="form-label">Recommended Action (Human Approval Required)</div>
              <div style={{ fontSize: '1.02rem', fontWeight: 600, marginTop: 4 }}>{latestRec.action}</div>
              <div className="muted" style={{ fontSize: '0.86rem', marginTop: 8 }}>
                <strong>Why relevant:</strong> {latestRec.reason}
              </div>
              <div className="muted" style={{ fontSize: '0.82rem', marginTop: 6 }}>
                <strong>Confidence rationale:</strong> {latestRec.confidence_explanation}
              </div>
              {latestRec.limitations && (
                <div className="muted" style={{ fontSize: '0.8rem', marginTop: 6 }}>
                  <strong>Limitations:</strong> {latestRec.limitations}
                </div>
              )}
              <div style={{ color: '#fcd34d', fontSize: '0.8rem', marginTop: 6 }}>
                <strong>Safety / Caution:</strong> {latestRec.risk_or_caution}
              </div>
            </div>

            <div className="grid-2">
              <div>
                <div className="form-label" style={{ marginBottom: 6 }}>Supporting Log Evidence (Current Incident)</div>
                <div className="log-box" style={{ maxHeight: 140 }}>
                  {latestRec.supporting_log_evidence.join('\n') || 'None extracted'}
                </div>
              </div>
              <div>
                <div className="form-label" style={{ marginBottom: 6 }}>Verification Steps</div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem' }}>
                  {latestRec.verification_steps.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            </div>

            {latestRec.memory_retrieved && (
              <div className="grid-2">
                <div className="card" style={{ background: 'rgba(239,68,68,0.06)' }}>
                  <div className="card-title" style={{ fontSize: '0.9rem', color: '#fca5a5', marginBottom: 8 }}>
                    Prior Failed Attempts (Do Not Repeat Blindly)
                  </div>
                  {latestRec.prior_failed_attempts.length === 0 ? (
                    <div className="muted" style={{ fontSize: '0.82rem' }}>No failed attempts recorded in recalled memories.</div>
                  ) : (
                    latestRec.prior_failed_attempts.map((fa, idx) => (
                      <div key={idx} style={{ fontSize: '0.82rem', marginBottom: 6 }}>
                        <StatusBadge value="FAILED" /> <strong>{fa.action}</strong>{' '}
                        <span className="muted">({fa.incident_id} • {fa.pipeline_name})</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="card" style={{ background: 'rgba(16,185,129,0.06)' }}>
                  <div className="card-title" style={{ fontSize: '0.9rem', color: '#6ee7b7', marginBottom: 8 }}>
                    Prior Verified Fixes
                  </div>
                  {latestRec.prior_successful_fixes.length === 0 ? (
                    <div className="muted" style={{ fontSize: '0.82rem' }}>No verified fixes in recalled memories.</div>
                  ) : (
                    latestRec.prior_successful_fixes.map((pf, idx) => (
                      <div key={idx} style={{ fontSize: '0.82rem', marginBottom: 6 }}>
                        <StatusBadge value={pf.verification_status} /> <strong>{pf.fix}</strong>{' '}
                        <span className="muted">({pf.incident_id})</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {latestRec.historical_incidents.length > 0 && (
              <div>
                <div className="form-label" style={{ marginBottom: 6 }}>Retrieved Hindsight Memories</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {latestRec.historical_incidents.map((hm, i) => (
                    <div key={i} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.82rem' }}>
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <span><strong>{hm.incident_id}</strong> — {hm.pipeline_name} (<StatusBadge value={hm.failure_category} />)</span>
                        {hm.relevance_score != null && <span className="mono muted">score: {hm.relevance_score}</span>}
                      </div>
                      <div className="muted" style={{ marginTop: 4 }}>{hm.excerpt}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Simulated Actions Runner (only for simulated scenarios) */}
      {matchedScenario && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Play size={17} /> Controlled ETL Simulator Actions</h2>
            <StatusBadge value="SIMULATED" />
          </div>
          <label className="row" style={{ marginBottom: 12, fontSize: '0.85rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={humanApproved} onChange={(e) => setHumanApproved(e.target.checked)} />
            <strong>Engineer Approval:</strong> I approve running the selected simulated troubleshooting action (required by Safety Policy NFR-08).
          </label>
          <div className="row">
            {matchedScenario.available_actions.map((act) => (
              <button
                key={act.action_id}
                className="btn"
                disabled={!humanApproved || busy !== null}
                onClick={() => handleSimAction(matchedScenario.pipeline_id, matchedScenario.scenario_id, act.action_id, act.label)}
              >
                <Play size={13} /> {act.label}
              </button>
            ))}
          </div>
          {simResultLog && <div className="log-box" style={{ marginTop: 12 }}>{simResultLog}</div>}
        </div>
      )}

      {/* Attempts & Resolution Forms */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Wrench size={17} /> Troubleshooting Attempts ({incident.attempts.length})</h2>
          </div>
          {incident.attempts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
              {incident.attempts.map((a) => (
                <div key={a.attempt_id} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.83rem' }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong>{a.action}</strong>
                    <div className="row">
                      <StatusBadge value={a.result} />
                      {a.retained_in_hindsight && <StatusBadge value="RETAINED" />}
                    </div>
                  </div>
                  {a.notes && <div className="muted" style={{ marginTop: 4 }}>{a.notes}</div>}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleRecordAttempt} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Record New Attempt *</label>
              <input className="input" required placeholder="e.g., Restart pipeline / Update column mapping" value={attAction} onChange={(e) => setAttAction(e.target.value)} />
            </div>
            <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <select className="select" value={attResult} onChange={(e) => setAttResult(e.target.value as typeof attResult)}>
                <option value="FAILED">FAILED</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="PARTIAL">PARTIAL</option>
                <option value="INCONCLUSIVE">INCONCLUSIVE</option>
              </select>
              <input className="input" placeholder="Reason for attempt" value={attReason} onChange={(e) => setAttReason(e.target.value)} />
            </div>
            <input className="input" placeholder="Outcome notes (e.g., Error persisted / Loaded 1,420 rows)" value={attNotes} onChange={(e) => setAttNotes(e.target.value)} />
            <button type="submit" className="btn btn-sm" disabled={busy !== null}>Save Attempt & Retain to Hindsight</button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><CheckCircle2 size={17} /> Resolution & Verification ({incident.resolutions.length})</h2>
          </div>
          {incident.resolutions.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
              {incident.resolutions.map((r) => (
                <div key={r.resolution_id} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.83rem' }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong>{r.fix_description}</strong>
                    <div className="row">
                      <StatusBadge value={r.verification_status} />
                      <StatusBadge value={r.outcome} />
                    </div>
                  </div>
                  <div className="muted" style={{ marginTop: 4 }}>Root cause: {r.root_cause}</div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleRecordResolution} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Root Cause *</label>
              <input className="input" required placeholder="Verified root cause" value={rootCause} onChange={(e) => setRootCause(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Resolution / Fix Applied *</label>
              <input className="input" required placeholder="e.g., Updated source-to-target column mapping" value={fixDesc} onChange={(e) => setFixDesc(e.target.value)} />
            </div>
            <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <select className="select" value={verifStatus} onChange={(e) => setVerifStatus(e.target.value as typeof verifStatus)}>
                <option value="ENGINEER_VERIFIED">ENGINEER_VERIFIED</option>
                <option value="TEST_VERIFIED">TEST_VERIFIED</option>
                <option value="UNVERIFIED">UNVERIFIED</option>
              </select>
              <select className="select" value={resOutcome} onChange={(e) => setResOutcome(e.target.value as typeof resOutcome)}>
                <option value="SUCCESS">SUCCESS</option>
                <option value="PARTIAL">PARTIAL</option>
                <option value="FAILED">FAILED</option>
              </select>
            </div>
            <input className="input" placeholder="Verification notes" value={resNotes} onChange={(e) => setResNotes(e.target.value)} />
            <button type="submit" className="btn btn-success btn-sm" disabled={busy !== null}>Record Verified Resolution & Retain</button>
          </form>
        </div>
      </div>

      {/* Recommendation Feedback */}
      {latestRec && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><MessageSquarePlus size={17} /> Engineer Feedback on {latestRec.recommendation_id}</h2>
          </div>
          <form onSubmit={(e) => handleSubmitFeedback(latestRec.recommendation_id, e)} className="grid-2">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="form-group">
                  <label className="form-label">Feedback Type</label>
                  <select className="select" value={fbType} onChange={(e) => setFbType(e.target.value as typeof fbType)}>
                    <option value="ACCEPT">ACCEPT (Worked)</option>
                    <option value="REJECT">REJECT (Failed)</option>
                    <option value="CORRECTION">CORRECTION (Partial / Changed)</option>
                    <option value="NEEDS_MORE_EVIDENCE">NEEDS_MORE_EVIDENCE</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Outcome</label>
                  <select className="select" value={fbOutcome} onChange={(e) => setFbOutcome(e.target.value as typeof fbOutcome)}>
                    <option value="SUCCESS">SUCCESS</option>
                    <option value="FAILED">FAILED</option>
                    <option value="PARTIAL">PARTIAL</option>
                    <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
                  </select>
                </div>
              </div>
              <input className="input" placeholder="Correction or what actually resolved/failed" value={fbCorrection} onChange={(e) => setFbCorrection(e.target.value)} />
              <input className="input" placeholder="Additional notes" value={fbNotes} onChange={(e) => setFbNotes(e.target.value)} />
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null}>Submit Feedback to Hindsight</button>
            </div>
            <div>
              <div className="form-label" style={{ marginBottom: 6 }}>Submitted Feedback ({incident.feedbacks.length})</div>
              {incident.feedbacks.length === 0 ? (
                <div className="muted" style={{ fontSize: '0.84rem' }}>No feedback recorded yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {incident.feedbacks.map((f) => (
                    <div key={f.feedback_id} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.82rem' }}>
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <span><StatusBadge value={f.feedback_type} /> <StatusBadge value={f.outcome} /></span>
                        <span className="muted mono">{f.source}</span>
                      </div>
                      {f.correction && <div style={{ marginTop: 4 }}>{f.correction}</div>}
                      {f.notes && <div className="muted" style={{ marginTop: 2 }}>{f.notes}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </form>
        </div>
      )}
    </>
  );
};
