import React from 'react';

const STATUS_COLOR = {
  healthy: '#22c55e',
  degraded: '#f59e0b',
  unreachable: '#ef4444',
  unknown: '#6b7280',
};

const STATUS_BG = {
  healthy: 'rgba(34,197,94,0.08)',
  degraded: 'rgba(245,158,11,0.08)',
  unreachable: 'rgba(239,68,68,0.08)',
  unknown: 'rgba(107,114,128,0.08)',
};

export default function ServiceCard({ service }) {
  const color = STATUS_COLOR[service.status] || STATUS_COLOR.unknown;
  const bg = STATUS_BG[service.status] || STATUS_BG.unknown;

  return (
    <div style={{
      border: `1px solid ${color}33`,
      borderRadius: 10,
      padding: '18px 22px',
      background: bg,
      minWidth: 200,
      flex: 1,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: 0.3 }}>{service.name}</span>
        <span style={{
          fontSize: 11,
          fontWeight: 600,
          padding: '3px 10px',
          borderRadius: 20,
          background: color + '22',
          color,
          textTransform: 'uppercase',
          letterSpacing: 0.8,
        }}>
          {service.status}
        </span>
      </div>

      <div style={{ fontSize: 13, color: '#94a3b8', display: 'grid', gap: 5 }}>
        <Row label="Latency" value={service.latencyMs != null ? `${service.latencyMs} ms` : '—'} />
        <Row label="Routed" value={`${service.requestsRouted} reqs`} />
        <Row label="Failures" value={service.consecutiveFailures} />
        <Row label="Last check" value={service.lastChecked ? new Date(service.lastChecked).toLocaleTimeString() : '—'} />
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span style={{ color: '#64748b' }}>{label}</span>
      <span style={{ color: '#cbd5e1', fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  );
}
