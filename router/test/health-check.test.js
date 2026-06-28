/**
 * Integration test: verifies each backend service exposes a /health endpoint
 * and that the router's /status endpoint reflects service states.
 *
 * Run after `docker compose up -d` with: npm test (from the router directory).
 * Intended to be called by CI after containers are healthy.
 */

const ROUTER_URL = process.env.ROUTER_URL || 'http://localhost:3000';
const SERVICE_URLS = [
  process.env.SERVICE_A_URL || 'http://localhost:3001',
  process.env.SERVICE_B_URL || 'http://localhost:3002',
  process.env.SERVICE_C_URL || 'http://localhost:3003',
];

let passed = 0;
let failed = 0;

async function fetchJSON(url) {
  const { default: fetch } = await import('node-fetch');
  const res = await fetch(url, { timeout: 5000 });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

async function assert(label, fn) {
  try {
    await fn();
    console.log(`  PASS  ${label}`);
    passed++;
  } catch (err) {
    console.log(`  FAIL  ${label}: ${err.message}`);
    failed++;
  }
}

async function run() {
  console.log('\nHealth-check integration tests\n');

  for (const url of SERVICE_URLS) {
    await assert(`${url}/health returns status field`, async () => {
      const body = await fetchJSON(`${url}/health`);
      if (!body.status) throw new Error('missing status field');
    });

    await assert(`${url}/health returns service field`, async () => {
      const body = await fetchJSON(`${url}/health`);
      if (!body.service) throw new Error('missing service field');
    });

    await assert(`${url}/metrics returns text/plain`, async () => {
      const { default: fetch } = await import('node-fetch');
      const res = await fetch(`${url}/metrics`);
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('text/plain')) throw new Error(`unexpected content-type: ${ct}`);
    });
  }

  await assert('router /status returns services array', async () => {
    const body = await fetchJSON(`${ROUTER_URL}/status`);
    if (!Array.isArray(body.services)) throw new Error('services is not an array');
    if (body.services.length !== 3) throw new Error(`expected 3 services, got ${body.services.length}`);
  });

  await assert('router /status services have required fields', async () => {
    const body = await fetchJSON(`${ROUTER_URL}/status`);
    for (const s of body.services) {
      for (const field of ['name', 'url', 'status', 'lastChecked']) {
        if (s[field] === undefined) throw new Error(`service missing field: ${field}`);
      }
    }
  });

  await assert('router /metrics returns text/plain', async () => {
    const { default: fetch } = await import('node-fetch');
    const res = await fetch(`${ROUTER_URL}/metrics`);
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('text/plain')) throw new Error(`unexpected content-type: ${ct}`);
  });

  await assert('router /proxy/api/data returns routed response', async () => {
    const body = await fetchJSON(`${ROUTER_URL}/proxy/api/data`);
    if (!body.service) throw new Error('missing service field in proxied response');
  });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Test runner error:', err.message);
  process.exit(1);
});
