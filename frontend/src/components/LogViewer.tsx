import React, { useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';

interface Props {
  content: string;
  title?: string;
  maxHeight?: number;
}

export const LogViewer: React.FC<Props> = ({ content, title, maxHeight = 280 }) => {
  const [query, setQuery] = useState('');
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [copied, setCopied] = useState(false);

  const rawLines = (content || '').split(/\r?\n/);
  const filtered = rawLines
    .map((line, index) => ({ line, num: index + 1 }))
    .filter(({ line }) => {
      if (query && !line.toLowerCase().includes(query.toLowerCase())) return false;
      if (onlyErrors && !/(error|exception|failed|warn|fatal|429)/i.test(line)) return false;
      return true;
    });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable in headless/test env
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="row" style={{ flex: 1, minWidth: 180 }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: 260 }}>
            <Search size={13} style={{ position: 'absolute', left: 9, top: 10, color: 'var(--text-muted)' }} />
            <input
              type="search"
              aria-label={title ? `Filter ${title}` : 'Filter log lines'}
              className="input"
              style={{ paddingLeft: 28, paddingTop: 5, paddingBottom: 5, fontSize: '0.78rem' }}
              placeholder="Filter log lines..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={`chip-btn ${onlyErrors ? 'active' : ''}`}
            aria-pressed={onlyErrors}
            onClick={() => setOnlyErrors((v) => !v)}
          >
            Errors & Warnings only
          </button>
        </div>
        <button type="button" className="btn btn-sm" onClick={handleCopy}>
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div className="log-box mono" style={{ maxHeight }}>
        {filtered.length === 0 ? (
          <div className="muted">No log lines match the current filter.</div>
        ) : (
          filtered.map(({ line, num }) => {
            const lower = line.toLowerCase();
            const cls =
              lower.includes('error') || lower.includes('exception') || lower.includes('failed') || lower.includes('429')
                ? 'error'
                : lower.includes('warn')
                  ? 'warn'
                  : lower.includes('success')
                    ? 'success'
                    : '';
            return (
              <div key={num} className={`log-line ${cls}`}>
                <span className="log-line-num">{num}</span>
                <span>{line}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
