import React, { useEffect, useState, useCallback } from 'react';
import ServiceCard from './components/ServiceCard';
import LatencyChart from './components/LatencyChart';
import RoutingLog from './components/RoutingLog';

const ROUTER_STATUS_URL = import.meta.env.VITE_ROUTER_URL
  ? `${import.meta.env.VITE_ROUTER_URL}/status`
  : '/api/status';

const POLL_MS = 3000;
const MAX_HISTORY = 40;

const styles = {
  root: {
    minHeight: '100vh',
    background: '#0f1117',
    color: '#e2e8f0',
    padding: '28px 32px',
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 32,
    borderBottom: '1px solid #1e293b',
    paddingBottom: 16,
  },
  title: { fontSize: 22, fontWeight: 700, letterSpacing: 0.5, color: '#f1f5f9' },
  subtitle: { fontSize: 13, color: '#475569', marginTop: 3 },
  badge: {
    fontSize: 11,
    padding: '4px 12px',
    borderRadius: 20,
    fontWeight: 600,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  section: { marginBottom: 32 },
  sectionTitle: { fontSize: 13, fontWeight: 600, color: '#64748b', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 14 },
  cardsRow: { display: 'flex', gap: 16, flexWrap: 'wrap' },
  panel: {
    background: '#0d1117',
    border: '1px solid #1e293b',
    borderRadius: 12,
    padding: '20px 24px',
  },
  statRow: { display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 32 },
  stat: {
    background: '#0d1117',
    border: '1px solid #1e293b',
    borderRadius: 10,
    padding: '14px 22px',
    minWidth: 130,
  },
  statLabel: { fontSize: 11, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 },
  statValue: { fontSize: 26, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#f1f5f9' },
};

function formatUptime(seconds) {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export default function App() {
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [error, setError] = useState(null);

  const poll = useCallback(async () => {
    try {
      const res = await fetch(ROUTER_STATUS_URL);
      if (!res.ok) throw new Error(`Router returned ${res.status}`);
      const json = await res.json();
      setData(json);
      setError(null);
      setLastUpdated(new Date());

      setHistory((prev) => {
        const tick = {
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        };
        json.services.forEach((s) => {
          tick[s.name] = s.latencyMs;
        });
        const next = [...prev, tick];
        return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
      });
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    poll();
    const id = setInterval(poll, POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  const healthyCount = data ? data.services.filter((s) => s.status === 'healthy').length : 0;
  const allHealthy = data && healthyCount === data.services.length;

  return (
    <div style={styles.root}>
      <div style={styles.header}>
        <div>
          <div style={styles.title}>Control Plane Dashboard</div>
          <div style={styles.subtitle}>
            Service health · Traffic routing · Live metrics
            {lastUpdated && ` · Updated ${lastUpdated.toLocaleTimeString()}`}
          </div>
        </div>
        <div>
          {error ? (
            <span style={{ ...styles.badge, background: '#ef444422', color: '#ef4444', border: '1px solid #ef444433' }}>
              Router offline
            </span>
          ) : (
            <span style={{
              ...styles.badge,
              background: allHealthy ? '#22c55e22' : '#f59e0b22',
              color: allHealthy ? '#22c55e' : '#f59e0b',
              border: `1px solid ${allHealthy ? '#22c55e33' : '#f59e0b33'}`,
            }}>
              {data ? `${healthyCount}/${data.services.length} healthy` : 'connecting…'}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div style={{ background: '#ef444411', border: '1px solid #ef444433', borderRadius: 8, padding: '12px 18px', marginBottom: 24, fontSize: 13, color: '#f87171' }}>
          Cannot reach router: {error}. Make sure Docker Compose is running.
        </div>
      )}

      {data && (
        <>
          <div style={styles.statRow}>
            <div style={styles.stat}>
              <div style={styles.statLabel}>Total Requests</div>
              <div style={styles.statValue}>{data.totalRequests.toLocaleString()}</div>
            </div>
            <div style={styles.stat}>
              <div style={styles.statLabel}>Healthy Backends</div>
              <div style={{ ...styles.statValue, color: allHealthy ? '#22c55e' : '#f59e0b' }}>
                {healthyCount} / {data.services.length}
              </div>
            </div>
            <div style={styles.stat}>
              <div style={styles.statLabel}>Router Uptime</div>
              <div style={styles.statValue}>{formatUptime(data.uptime)}</div>
            </div>
            <div style={styles.stat}>
              <div style={styles.statLabel}>Avg Latency</div>
              <div style={styles.statValue}>
                {data.services.filter((s) => s.latencyMs != null).length > 0
                  ? `${Math.round(data.services.reduce((a, s) => a + (s.latencyMs || 0), 0) / data.services.filter((s) => s.latencyMs != null).length)} ms`
                  : '—'}
              </div>
            </div>
          </div>

          <div style={styles.section}>
            <div style={styles.sectionTitle}>Backend Services</div>
            <div style={styles.cardsRow}>
              {data.services.map((s) => (
                <ServiceCard key={s.name} service={s} />
              ))}
            </div>
          </div>

          <div style={styles.section}>
            <div style={styles.sectionTitle}>Latency History</div>
            <div style={styles.panel}>
              <LatencyChart history={history} />
            </div>
          </div>

          <div style={styles.section}>
            <div style={styles.sectionTitle}>Routing Decisions</div>
            <div style={styles.panel}>
              <RoutingLog entries={data.routingLog || []} />
            </div>
          </div>
        </>
      )}

      {!data && !error && (
        <div style={{ color: '#475569', fontSize: 14, textAlign: 'center', marginTop: 80 }}>
          Connecting to router…
        </div>
      )}
    </div>
  );
}
