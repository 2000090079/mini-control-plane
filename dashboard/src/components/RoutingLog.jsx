import React from 'react';

const STATUS_COLOR = {
  routed: '#22c55e',
  'no-healthy-backends': '#ef4444',
};

const BACKEND_COLOR = {
  'service-a': '#818cf8',
  'service-b': '#34d399',
  'service-c': '#fb923c',
};

export default function RoutingLog({ entries }) {
  const recent = [...entries].reverse().slice(0, 20);

  if (recent.length === 0) {
    return <p style={{ color: '#475569', fontSize: 13, padding: '12px 0' }}>No routing events yet.</p>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 320, overflowY: 'auto' }}>
      {recent.map((entry, i) => (
        <div key={i} style={{
          display: 'grid',
          gridTemplateColumns: '80px 90px 100px 1fr 50px',
          gap: 12,
          fontSize: 12,
          padding: '6px 10px',
          borderRadius: 6,
          background: i % 2 === 0 ? '#0f172a' : '#111827',
          fontVariantNumeric: 'tabular-nums',
          alignItems: 'center',
        }}>
          <span style={{ color: '#475569' }}>
            {new Date(entry.timestamp).toLocaleTimeString()}
          </span>
          <span style={{ color: STATUS_COLOR[entry.decision] || '#94a3b8', fontWeight: 600 }}>
            {entry.decision}
          </span>
          <span style={{ color: BACKEND_COLOR[entry.backend] || '#64748b' }}>
            {entry.backend || '—'}
          </span>
          <span style={{ color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {entry.path || ''}
          </span>
          <span style={{ color: '#94a3b8', textAlign: 'right' }}>
            {entry.latencyMs != null ? `${entry.latencyMs}ms` : ''}
          </span>
        </div>
      ))}
    </div>
  );
}
