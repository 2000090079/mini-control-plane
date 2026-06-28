# Mini Control Plane

A service health monitoring and automated traffic-routing system built to demonstrate control-plane patterns used in cloud networking infrastructure.

## What it does

- **3 backend microservices** (Node.js/Express) — each exposes `/health`, `/api/data`, and `/metrics` endpoints and simulates realistic variable latency and random failure rates
- **Traffic router** — polls all backends every 5 seconds, marks unhealthy instances, and routes incoming requests only to healthy backends using latency-weighted selection
- **Real-time dashboard** (React + Recharts) — live service status cards, latency history chart, and a scrolling routing decision log
- **Prometheus-style metrics** — every service and the router expose `/metrics` in the standard text exposition format (no Prometheus server required to read them)
- **Structured JSON logging** — all services emit structured logs with `timestamp`, `level`, `service`, and context fields
- **Docker Compose** — entire stack spins up with one command
- **GitHub Actions CI** — builds containers, waits for readiness, then runs integration tests against live endpoints before any merge

## Architecture

```
                          ┌─────────────┐
                          │  dashboard  │  :8080
                          │  (React)    │
                          └──────┬──────┘
                                 │ polls /status
                          ┌──────▼──────┐
                          │   router    │  :3000
                          │             │
                          └──┬───┬───┬──┘
             health polls    │   │   │    traffic routing
              every 5s       │   │   │
          ┌──────────────────┘   │   └──────────────────┐
          │                      │                       │
   ┌──────▼──────┐        ┌──────▼──────┐        ┌──────▼──────┐
   │  service-a  │        │  service-b  │        │  service-c  │
   │  :3001      │        │  :3002      │        │  :3003      │
   │  ~10% fail  │        │  ~20% fail  │        │  ~5% fail   │
   └─────────────┘        └─────────────┘        └─────────────┘
```

When a backend becomes degraded or unreachable the router automatically stops routing traffic to it and redistributes load across the remaining healthy instances.

## Quick start

```bash
git clone <repo>
cd mini-control-plane
docker compose up --build
```

| Service     | URL                          |
|-------------|------------------------------|
| Dashboard   | http://localhost:8080        |
| Router      | http://localhost:3000/status |
| Router metrics | http://localhost:3000/metrics |
| Service A   | http://localhost:3001/health |
| Service B   | http://localhost:3002/health |
| Service C   | http://localhost:3003/health |

## Local development (no Docker)

Run each service in a separate terminal:

```bash
# Terminal 1 — service-a
cd services/service-a && npm install && SERVICE_NAME=service-a PORT=3001 node index.js

# Terminal 2 — service-b
cd services/service-b && npm install && SERVICE_NAME=service-b PORT=3002 node index.js

# Terminal 3 — service-c
cd services/service-c && npm install && SERVICE_NAME=service-c PORT=3003 node index.js

# Terminal 4 — router
cd router && npm install && node index.js

# Terminal 5 — dashboard
cd dashboard && npm install && npm run dev
# open http://localhost:5173
```

## Simulating failures

Tune failure rates and latency via environment variables:

```bash
# Make service-b fail 80% of requests
docker compose stop service-b
FAILURE_RATE=0.8 docker compose up -d service-b
```

Watch the dashboard — service-b turns red and the router stops sending traffic to it within the next poll cycle.

## Metrics format

Services expose metrics in the [Prometheus text exposition format](https://prometheus.io/docs/instrumenting/exposition_formats/):

```
# HELP service_requests_total Total number of requests handled
# TYPE service_requests_total counter
service_requests_total{service="service-a"} 142
```

You can point a real Prometheus instance at any `/metrics` endpoint or just read the text directly.

## Running tests

```bash
cd router
npm install
# requires services to be running
npm test
```

The CI pipeline runs these tests automatically on every push.

## Environment variables

### Backend services (service-a, service-b, service-c)

| Variable          | Default | Description                              |
|-------------------|---------|------------------------------------------|
| `PORT`            | 3001    | Port to listen on                        |
| `SERVICE_NAME`    | service-a | Name used in logs and responses        |
| `FAILURE_RATE`    | 0.1     | Fraction of requests that return errors  |
| `BASE_LATENCY_MS` | 50      | Minimum simulated latency               |
| `LATENCY_JITTER_MS` | 200   | Random additional latency range         |

### Router

| Variable           | Default               | Description                        |
|--------------------|-----------------------|------------------------------------|
| `PORT`             | 3000                  | Port to listen on                  |
| `SERVICE_A_URL`    | http://localhost:3001 | Backend A base URL                 |
| `SERVICE_B_URL`    | http://localhost:3002 | Backend B base URL                 |
| `SERVICE_C_URL`    | http://localhost:3003 | Backend C base URL                 |
| `POLL_INTERVAL_MS` | 5000                  | How often to poll health endpoints |
| `HEALTH_TIMEOUT_MS`| 2000                  | Health check request timeout       |
