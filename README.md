# NexusGrid — Service Mesh Monitoring Dashboard

Real-time monitoring dashboard for microservices — health status, metrics charts, and alert management.

## Stack
| Layer | Tech |
|-------|------|
| Backend | Go Fiber, JWT auth, in-memory store |
| Frontend | React 18, Vite, TailwindCSS, Recharts |
| State | TanStack Query (auto-refresh) |

## Quick Start
```bash
# Backend
cd backend
go mod tidy
go run .

# Frontend
cd frontend
npm install
npm run dev
# → http://localhost:5173  (proxies API to :3001)
```

Default login: `admin` / `admin`

## Features
- 5 seeded services with health badges (healthy/degraded/down)
- 24h metric history (CPU, RAM, req/s) with Recharts line charts
- Alert panel with severity levels + acknowledge button
- JWT authentication (24h tokens)
