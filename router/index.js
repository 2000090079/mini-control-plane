const express = require('express');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const POLL_INTERVAL_MS = parseInt(process.env.POLL_INTERVAL_MS || '5000', 10);
const HEALTH_TIMEOUT_MS = parseInt(process.env.HEALTH_TIMEOUT_MS || '2000', 10);

const SERVICES = [
  { name: 'service-a', url: process.env.SERVICE_A_URL || 'http://localhost:3001' },
  { name: 'service-b', url: process.env.SERVICE_B_URL || 'http://localhost:3002' },
  { name: 'service-c', url: process.env.SERVICE_C_URL || 'http://localhost:3003' },
];

const MAX_LOG_ENTRIES = 100;

const serviceState = {};
SERVICES.forEach((s) => {
  serviceState[s.name] = {
    name: s.name,
    url: s.url,
    status: 'unknown',
    latencyMs: null,
    lastChecked: null,
    consecutiveFailures: 0,
    requestsRouted: 0,
  };
});

const routingLog = [];
let totalRequests = 0;
let routerStartTime = Date.now();

function log(level, message, extra = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'router',
    message,
    ...extra,
  };
  console.log(JSON.stringify(entry));
}

async function fetchWithTimeout(url, timeoutMs) {
  const { default: fetch } = await import('node-fetch');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function checkHealth(service) {
  const start = Date.now();
  try {
    const res = await fetchWithTimeout(`${service.url}/health`, HEALTH_TIMEOUT_MS);
    const latencyMs = Date.now() - start;
    const body = await res.json();

    const wasHealthy = serviceState[service.name].status === 'healthy';
    const nowHealthy = res.ok && body.status === 'healthy';

    serviceState[service.name].latencyMs = latencyMs;
    serviceState[service.name].lastChecked = new Date().toISOString();

    if (nowHealthy) {
      serviceState[service.name].status = 'healthy';
      serviceState[service.name].consecutiveFailures = 0;
      if (!wasHealthy) {
        log('info', `${service.name} recovered`, { latencyMs });
      }
    } else {
      serviceState[service.name].consecutiveFailures++;
      serviceState[service.name].status = 'degraded';
      log('warn', `${service.name} degraded`, {
        latencyMs,
        consecutiveFailures: serviceState[service.name].consecutiveFailures,
      });
    }
  } catch (err) {
    const latencyMs = Date.now() - start;
    serviceState[service.name].status = 'unreachable';
    serviceState[service.name].consecutiveFailures++;
    serviceState[service.name].latencyMs = latencyMs;
    serviceState[service.name].lastChecked = new Date().toISOString();
    log('error', `${service.name} unreachable`, {
      error: err.message,
      consecutiveFailures: serviceState[service.name].consecutiveFailures,
    });
  }
}

async function pollAll() {
  await Promise.all(SERVICES.map(checkHealth));
}

function pickBackend() {
  const healthy = SERVICES.filter((s) => serviceState[s.name].status === 'healthy');
  if (healthy.length === 0) return null;

  // Weighted round-robin: prefer lower latency
  const sorted = healthy.slice().sort((a, b) => {
    const la = serviceState[a.name].latencyMs || Infinity;
    const lb = serviceState[b.name].latencyMs || Infinity;
    return la - lb;
  });

  // Randomise between top-2 to avoid thundering herd on single fastest
  const pool = sorted.slice(0, Math.min(2, sorted.length));
  return pool[Math.floor(Math.random() * pool.length)];
}

app.get('/status', (req, res) => {
  res.json({
    services: Object.values(serviceState),
    routingLog: routingLog.slice(-50),
    totalRequests,
    uptime: Math.floor((Date.now() - routerStartTime) / 1000),
  });
});

app.all('/proxy/*', async (req, res) => {
  totalRequests++;
  const backend = pickBackend();

  if (!backend) {
    const entry = {
      timestamp: new Date().toISOString(),
      decision: 'no-healthy-backends',
      path: req.path,
      requestId: totalRequests,
    };
    routingLog.push(entry);
    if (routingLog.length > MAX_LOG_ENTRIES) routingLog.shift();
    log('error', 'no healthy backends available', { requestId: totalRequests });
    return res.status(503).json({ error: 'no healthy backends available' });
  }

  const targetPath = req.path.replace(/^\/proxy/, '');
  const targetUrl = `${backend.url}${targetPath}`;
  const start = Date.now();

  try {
    const { default: fetch } = await import('node-fetch');
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: { 'content-type': 'application/json' },
      body: ['POST', 'PUT', 'PATCH'].includes(req.method) ? JSON.stringify(req.body) : undefined,
    });

    const latencyMs = Date.now() - start;
    serviceState[backend.name].requestsRouted++;

    const entry = {
      timestamp: new Date().toISOString(),
      decision: 'routed',
      backend: backend.name,
      path: targetPath,
      status: upstream.status,
      latencyMs,
      requestId: totalRequests,
    };
    routingLog.push(entry);
    if (routingLog.length > MAX_LOG_ENTRIES) routingLog.shift();

    log('info', 'request routed', { backend: backend.name, latencyMs, status: upstream.status });

    const data = await upstream.json();
    res.status(upstream.status).json(data);
  } catch (err) {
    const latencyMs = Date.now() - start;
    log('error', 'proxy error', { backend: backend.name, error: err.message, latencyMs });
    res.status(502).json({ error: 'upstream error', backend: backend.name });
  }
});

app.get('/metrics', (req, res) => {
  const lines = [
    `# HELP router_requests_total Total requests received by the router`,
    `# TYPE router_requests_total counter`,
    `router_requests_total ${totalRequests}`,
    `# HELP router_uptime_seconds Router uptime in seconds`,
    `# TYPE router_uptime_seconds gauge`,
    `router_uptime_seconds ${Math.floor((Date.now() - routerStartTime) / 1000)}`,
  ];

  Object.values(serviceState).forEach((s) => {
    lines.push(
      `# HELP router_backend_healthy Whether backend is healthy (1=yes, 0=no)`,
      `# TYPE router_backend_healthy gauge`,
      `router_backend_healthy{backend="${s.name}"} ${s.status === 'healthy' ? 1 : 0}`,
      `router_backend_latency_ms{backend="${s.name}"} ${s.latencyMs ?? -1}`,
      `router_backend_requests_routed{backend="${s.name}"} ${s.requestsRouted}`,
    );
  });

  res.set('Content-Type', 'text/plain; version=0.0.4');
  res.send(lines.join('\n'));
});

// Start polling immediately then on interval
pollAll();
setInterval(pollAll, POLL_INTERVAL_MS);

app.listen(PORT, () => {
  log('info', 'router started', { port: PORT, pollIntervalMs: POLL_INTERVAL_MS, backends: SERVICES.map((s) => s.name) });
});
