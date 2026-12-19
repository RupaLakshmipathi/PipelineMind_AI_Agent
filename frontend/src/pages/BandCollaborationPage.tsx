import React, { useEffect, useState } from 'react';
import { AlertTriangle, MessageSquare, Send } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';
import type { HealthResponse } from '../types';

interface Props {
  onOpenIncident: (incidentId: string) => void;
}

export const BandCollaborationPage: React.FC<Props> = ({ onOpenIncident }) => {
  const { pushToast } = useToast();
  const [bandHealth, setBandHealth] = useState<HealthResponse['band'] | null>(null);
  const [roomId, setRoomId] = useState('data-eng-oncall');
  const [sender, setSender] = useState('alice_de');
  const [message, setMessage] = useState(
    'Investigate Orders ETL failure: SchemaMismatchError: Expected order_email but received email_address.',
  );
  const [messages, setMessages] = useState<Array<{
    role: 'engineer' | 'agent';
    sender: string;
    text: string;
    incidentId?: string;
    recId?: string;
    deliveryNote?: string;
  }>>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getHealth().then((h) => setBandHealth(h.band)).catch(() => {});
  }, []);

  const lastRecId = [...messages].reverse().find((m) => m.recId)?.recId;

  const sendMessageText = async (outgoing: string) => {
    if (!outgoing.trim()) return;
    setSending(true);
    setError(null);
    setMessages((prev) => [...prev, { role: 'engineer', sender, text: outgoing }]);

    try {
      const res = await api.sendBandMessage({ room_id: roomId, sender, message: outgoing });
      const deliveryNote = res.band_delivery.posted_to_band
        ? 'Posted to live Band Desktop room'
        : res.band_delivery.reason || res.band_delivery.error || 'Local bridge preview';
      setMessages((prev) => [
        ...prev,
        {
          role: 'agent',
          sender: 'PipelineMind Agent',
          text: res.reply_text,
          incidentId: res.incident_id,
          recId: res.recommendation_id,
          deliveryNote,
        },
      ]);
      pushToast('success', `Band turn processed (${res.action}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Band bridge call failed.';
      setError(msg);
      pushToast('error', msg);
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const outgoing = message.trim();
    if (!outgoing) return;
    setMessage('');
    await sendMessageText(outgoing);
  };

  const quickPrompts = [
    'Investigate Customer ETL failure: ColumnNotFoundException: customer_email does not exist.',
    'Investigate Orders ETL failure: SchemaMismatchError: Expected order_email but received email_address.',
    ...(lastRecId
      ? [
          `${lastRecId} ACCEPT: Followed recommendation and verified pipeline succeeded.`,
          `${lastRecId} CORRECTION: Upstream API v2 nested contract changed; updated flattener.`,
        ]
      : []),
  ];

  return (
    <>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><MessageSquare size={18} /> Band AI Desktop & SDK Collaboration</h2>
          {bandHealth && <StatusBadge value={bandHealth.connected ? 'CONNECTED' : 'LOCAL BRIDGE'} />}
        </div>

        {bandHealth && !bandHealth.connected && (
          <div className="alert alert-warn" style={{ marginBottom: 14 }}>
            <AlertTriangle size={18} />
            <div>
              <strong>Live Band Desktop Room Not Connected:</strong> {bandHealth.error}
              <div className="muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>
                <span className="mono">band-sdk</span> installed: <strong>{bandHealth.sdk_installed ? 'YES' : 'NO'}</strong>. You can test the exact Band message → backend → Hindsight → feedback workflow below via the local Band bridge, or run <span className="mono">python backend/run_band_agent.py</span> once <span className="mono">BAND_AGENT_ID</span> and <span className="mono">BAND_API_KEY</span> are configured.
              </div>
            </div>
          </div>
        )}

        <div style={{ marginBottom: 12 }}>
          <div className="form-label" style={{ marginBottom: 6 }}>Quick Room Prompts</div>
          <div className="row">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                className="chip-btn"
                disabled={sending}
                onClick={() => setMessage(qp)}
              >
                {qp.slice(0, 62)}{qp.length > 62 ? '...' : ''}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSend} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="form-group">
              <label className="form-label">Band Room ID</label>
              <input className="input mono" value={roomId} onChange={(e) => setRoomId(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Engineer Handle</label>
              <input className="input mono" value={sender} onChange={(e) => setSender(e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Message / Incident Report / Correction (include REC-XXXX for feedback)</label>
            <textarea className="textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={sending}>
              <Send size={14} /> {sending ? 'Sending...' : 'Send to PipelineMind Band Adapter'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Room Transcript</h3>
          {lastRecId && <span className="badge badge-blue mono">Latest Rec: {lastRecId}</span>}
        </div>
        {messages.length === 0 ? (
          <div className="muted" style={{ fontSize: '0.85rem' }}>
            Send a message above to start a Band human-agent troubleshooting turn. After the agent replies with a <span className="mono">REC-...</span> ID, click a quick feedback prompt or reply with <span className="mono">REC-XXXXXXXX CORRECTION: ...</span> to verify feedback retention in Hindsight.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {messages.map((m, idx) => (
              <div
                key={idx}
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: m.role === 'agent' ? 'var(--accent-soft)' : 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  alignSelf: m.role === 'engineer' ? 'flex-end' : 'flex-start',
                  maxWidth: '90%',
                  width: '100%',
                }}
              >
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                  <strong>@{m.sender}</strong>
                  <div className="row">
                    {m.deliveryNote && <span className="badge badge-muted">{m.deliveryNote}</span>}
                    {m.incidentId && (
                      <button type="button" className="btn btn-sm" onClick={() => onOpenIncident(m.incidentId!)}>
                        Open {m.incidentId}
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.86rem' }}>{m.text}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};
