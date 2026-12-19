import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, GitCompare, Play } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';
import type { EvaluationResult, IncidentSummary } from '../types';

interface Props {
  initialIncidentId?: string;
}

export const MemoryComparisonPage: React.FC<Props> = ({ initialIncidentId }) => {
  const { pushToast } = useToast();
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [selectedId, setSelectedId] = useState(initialIncidentId || '');
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [pastRuns, setPastRuns] = useState<EvaluationResult[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [incList, evalList] = await Promise.all([api.listIncidents(), api.listEvaluations()]);
      setIncidents(incList);
      setPastRuns(evalList);
      setSelectedId((prev) => prev || incList[0]?.incident_id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incidents.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (initialIncidentId) setSelectedId(initialIncidentId);
  }, [initialIncidentId]);

  const handleRun = async () => {
    if (!selectedId) return;
    setRunning(true);
    setError(null);
    try {
      const res = await api.runEvaluation(selectedId);
      setResult(res);
      pushToast(
        res.comparison_summary.memory_retrieved ? 'success' : 'info',
        res.comparison_summary.memory_retrieved
          ? `Hindsight recalled ${res.comparison_summary.historical_incidents_retrieved} prior incident(s) for ${selectedId}.`
          : `Evaluation ${res.evaluation_id} completed.`,
      );
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Evaluation failed.';
      setError(msg);
      pushToast('error', msg);
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><GitCompare size={18} /> Memory OFF vs Memory ON Comparison</h2>
          <StatusBadge value="EVALUATION" />
        </div>
        <p className="muted" style={{ fontSize: '0.85rem', marginTop: 0 }}>
          Run the exact same incident with Hindsight disabled (<strong>Memory OFF</strong>) and enabled (<strong>Memory ON</strong>) to measure how historical incident experience changes the recommendation.
        </p>

        {error && <div className="alert alert-error" style={{ marginBottom: 12 }}><AlertCircle size={17} /><div>{error}</div></div>}

        <div className="row">
          <select aria-label="Select incident for Memory OFF vs ON evaluation" className="select" style={{ maxWidth: 460 }} value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
            <option value="">-- Select an incident --</option>
            {incidents.map((inc) => (
              <option key={inc.incident_id} value={inc.incident_id}>
                {inc.incident_id} — {inc.pipeline_name}: {inc.title}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary" disabled={!selectedId || running} onClick={handleRun}>
            <Play size={14} /> {running ? 'Comparing...' : 'Run OFF vs ON Evaluation'}
          </button>
        </div>
      </div>

      {result && (
        <>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Comparison Summary ({result.evaluation_id})</h3>
              {result.is_simulated && <StatusBadge value="SIMULATED" />}
            </div>

            {result.comparison_summary.recommendations_differ && (
              <div className="alert alert-success" style={{ marginBottom: 12 }}>
                <CheckCircle2 size={18} />
                <div>
                  <strong>Hindsight Changed the Recommendation:</strong> Memory ON surfaced {result.comparison_summary.prior_failed_attempts_surfaced} prior failed attempt(s) and {result.comparison_summary.prior_successful_fixes_surfaced} verified fix(es) from {result.comparison_summary.evidence_references.join(', ') || 'Hindsight'}.
                </div>
              </div>
            )}

            <div className="row">
              <span className="badge badge-blue">Historical Incidents Retrieved: {result.comparison_summary.historical_incidents_retrieved}</span>
              <span className="badge badge-red">Prior Failed Attempts Surfaced: {result.comparison_summary.prior_failed_attempts_surfaced}</span>
              <span className="badge badge-green">Prior Verified Fixes Surfaced: {result.comparison_summary.prior_successful_fixes_surfaced}</span>
              <StatusBadge value={result.comparison_summary.recommendations_differ ? 'RECOMMENDATIONS DIFFER' : 'IDENTICAL'} />
            </div>
            {result.comparison_summary.memory_error && (
              <div className="alert alert-warn" style={{ marginTop: 12 }}>
                <AlertCircle size={16} />
                <div>Hindsight Recall Error: {result.comparison_summary.memory_error}</div>
              </div>
            )}
          </div>

          <div className="grid-2">
            {[
              { title: 'Configuration A: Memory OFF (No Hindsight)', rec: result.memory_off, isMemOn: false },
              { title: 'Configuration B: Memory ON (With Hindsight)', rec: result.memory_on, isMemOn: true },
            ].map(({ title, rec, isMemOn }) => (
              <div
                key={title}
                className="card"
                style={{
                  borderColor: isMemOn && rec?.memory_retrieved ? 'rgba(16,185,129,0.5)' : undefined,
                  background: isMemOn && rec?.memory_retrieved ? 'rgba(16,185,129,0.04)' : undefined,
                }}
              >
                <div className="card-header">
                  <h3 className="card-title">{title}</h3>
                  {rec && <StatusBadge value={`Confidence: ${rec.confidence}`} />}
                </div>
                {rec ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.85rem' }}>
                    <div><strong>Proposed Action:</strong> {rec.action}</div>
                    <div className="muted"><strong>Reasoning:</strong> {rec.reason}</div>
                    <div>
                      <strong>Evidence References:</strong>{' '}
                      {rec.evidence_references.length > 0 ? <span className="mono">{rec.evidence_references.join(', ')}</span> : <span className="muted">None</span>}
                    </div>
                    <div>
                      <strong>Prior Failed Attempts Identified:</strong>{' '}
                      {rec.prior_failed_attempts.length > 0
                        ? rec.prior_failed_attempts.map((f) => `${f.action} (${f.incident_id})`).join('; ')
                        : <span className="muted">None</span>}
                    </div>
                    {rec.limitations && <div className="muted" style={{ fontSize: '0.8rem' }}><strong>Limitations:</strong> {rec.limitations}</div>}
                  </div>
                ) : (
                  <div className="muted">No recommendation record.</div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {pastRuns.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Past Evaluation Runs</h3>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Eval ID</th>
                  <th scope="col">Incident</th>
                  <th scope="col">Retrieved</th>
                  <th scope="col">Failed Attempts Surfaced</th>
                  <th scope="col">Differ?</th>
                </tr>
              </thead>
              <tbody>
                {pastRuns.map((r) => (
                  <tr key={r.evaluation_id}>
                    <td className="mono">{r.evaluation_id}</td>
                    <td className="mono">{r.incident_id}</td>
                    <td>{r.comparison_summary.historical_incidents_retrieved}</td>
                    <td>{r.comparison_summary.prior_failed_attempts_surfaced}</td>
                    <td><StatusBadge value={r.comparison_summary.recommendations_differ ? 'YES' : 'NO'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
};
