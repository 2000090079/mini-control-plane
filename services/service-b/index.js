const express = require('express');

const app = express();
const PORT = process.env.PORT || 3001;
const SERVICE_NAME = process.env.SERVICE_NAME || 'service-a';

// Configurable failure and latency parameters via env
const FAILURE_RATE = parseFloat(process.env.FAILURE_RATE || '0.1');
const BASE_LATENCY_MS = parseInt(process.env.BASE_LATENCY_MS || '50', 10);
const LATENCY_JITTER_MS = parseInt(process.env.LATENCY_JITTER_MS || '200', 10);

let requestCount = 0;
let errorCount = 0;
let totalLatencyMs = 0;
const startTime = Date.now();

function log(level, message, extra = {}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service: SERVICE_NAME,
    message,
    ...extra,
  }));
}

function simulateLatency() {
  return BASE_LATENCY_MS + Math.floor(Math.random() * LATENCY_JITTER_MS);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

app.get('/health', async (req, res) => {
  const latency = simulateLatency();
  await sleep(latency);

  const failing = Math.random() < FAILURE_RATE;

  if (failing) {
    errorCount++;
    log('warn', 'health check returning degraded', { latencyMs: latency });
    return res.status(503).json({
      status: 'degraded',
      service: SERVICE_NAME,
      latencyMs: latency,
      uptime: Math.floor((Date.now() - startTime) / 1000),
    });
  }

  log('info', 'health check ok', { latencyMs: latency });
  res.json({
    status: 'healthy',
    service: SERVICE_NAME,
    latencyMs: latency,
    uptime: Math.floor((Date.now() - startTime) / 1000),
  });
});

app.get('/api/data', async (req, res) => {
  const latency = simulateLatency();
  await sleep(latency);
  requestCount++;
  totalLatencyMs += latency;

  const failing = Math.random() < FAILURE_RATE;
  if (failing) {
    errorCount++;
    log('error', 'request failed', { latencyMs: latency, path: req.path });
    return res.status(500).json({ error: 'internal service error', service: SERVICE_NAME });
  }

  log('info', 'request handled', { latencyMs: latency, requestCount });
  res.json({
    service: SERVICE_NAME,
    data: `response from ${SERVICE_NAME}`,
    latencyMs: latency,
    requestNumber: requestCount,
  });
});

app.get('/metrics', (req, res) => {
  const avgLatency = requestCount > 0 ? (totalLatencyMs / requestCount).toFixed(2) : 0;
  const uptimeSeconds = Math.floor((Date.now() - startTime) / 1000);

  const output = [
    `# HELP service_requests_total Total number of requests handled`,
    `# TYPE service_requests_total counter`,
    `service_requests_total{service="${SERVICE_NAME}"} ${requestCount}`,
    `# HELP service_errors_total Total number of errors`,
    `# TYPE service_errors_total counter`,
    `service_errors_total{service="${SERVICE_NAME}"} ${errorCount}`,
    `# HELP service_avg_latency_ms Average request latency in milliseconds`,
    `# TYPE service_avg_latency_ms gauge`,
    `service_avg_latency_ms{service="${SERVICE_NAME}"} ${avgLatency}`,
    `# HELP service_uptime_seconds Service uptime in seconds`,
    `# TYPE service_uptime_seconds gauge`,
    `service_uptime_seconds{service="${SERVICE_NAME}"} ${uptimeSeconds}`,
  ].join('\n');

  res.set('Content-Type', 'text/plain; version=0.0.4');
  res.send(output);
});

app.listen(PORT, () => {
  log('info', `${SERVICE_NAME} started`, { port: PORT, failureRate: FAILURE_RATE, baseLatencyMs: BASE_LATENCY_MS });
});
