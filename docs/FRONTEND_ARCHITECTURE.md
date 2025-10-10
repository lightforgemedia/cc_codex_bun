# Frontend Architecture for ADLS

## Overview

This document outlines three frontend options for the Autonomous Development Loop System, ranging from lightweight monitoring dashboards to full-featured web applications.

## Current State

**Backend:** The ADLS orchestrator (apps/agent-loop/) processes issues through 7 stages with state persistence in `.agent-loop/queue-state.json`

**CLI:** Standalone binary (`dist/agent-loop/agent-loop`) provides programmatic access

**Gap:** No visual interface for monitoring, controlling, or analyzing the autonomous loop

---

## Frontend Options

### Option 1: Real-Time Dashboard (Minimal)

**Best for:** Monitoring autonomous operations without intervention

**Tech Stack:**
- Bun HTTP server + WebSocket
- Plain HTML/CSS/JS (no build step)
- Chart.js for metrics visualization
- Served from CLI binary itself

**Features:**
- ✅ Real-time issue queue status
- ✅ Live progress tracking per issue
- ✅ Stage transition visualization
- ✅ Success/failure metrics
- ✅ Cost tracking dashboard
- ✅ Rollback history
- ❌ No issue editing
- ❌ No orchestrator control

**Implementation:**

```typescript
// apps/agent-loop/src/server.ts
import { serve } from "bun";

export function startDashboardServer(orchestrator: Orchestrator) {
  const clients = new Set<ServerWebSocket>();

  const server = serve({
    port: 3939,

    fetch(req, server) {
      const url = new URL(req.url);

      // Serve dashboard HTML
      if (url.pathname === "/") {
        return new Response(DASHBOARD_HTML, {
          headers: { "Content-Type": "text/html" }
        });
      }

      // WebSocket upgrade for real-time updates
      if (url.pathname === "/ws") {
        const success = server.upgrade(req);
        return success
          ? undefined
          : new Response("WebSocket upgrade failed", { status: 500 });
      }

      // REST API endpoints
      if (url.pathname === "/api/status") {
        return Response.json({
          queue: orchestrator.getQueueStatus(),
          health: orchestrator.getHealth(),
          metrics: orchestrator.getMetrics()
        });
      }

      return new Response("Not found", { status: 404 });
    },

    websocket: {
      open(ws) {
        clients.add(ws);
        ws.send(JSON.stringify({
          type: "init",
          data: orchestrator.getFullState()
        }));
      },

      message(ws, message) {
        const msg = JSON.parse(message as string);

        if (msg.type === "subscribe") {
          // Handle subscriptions
        }
      },

      close(ws) {
        clients.delete(ws);
      }
    }
  });

  // Broadcast state changes
  orchestrator.on("state-change", (event) => {
    const message = JSON.stringify({
      type: "issue:progress",
      data: event
    });

    for (const client of clients) {
      client.send(message);
    }
  });

  console.log(`📊 Dashboard: http://localhost:3939`);
  return server;
}
```

**Dashboard UI (dashboard.html):**

```html
<!DOCTYPE html>
<html>
<head>
  <title>ADLS Dashboard</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #0d1117;
      color: #c9d1d9;
      padding: 20px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 30px;
      padding: 20px;
      background: #161b22;
      border-radius: 8px;
    }
    .status-indicator {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      margin-right: 8px;
    }
    .healthy { background: #3fb950; }
    .degraded { background: #d29922; }
    .unhealthy { background: #f85149; }
    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 20px;
      margin-bottom: 30px;
    }
    .metric-card {
      background: #161b22;
      padding: 20px;
      border-radius: 8px;
      border: 1px solid #30363d;
    }
    .metric-value {
      font-size: 2em;
      font-weight: bold;
      color: #58a6ff;
    }
    .metric-label {
      color: #8b949e;
      margin-bottom: 10px;
    }
    .issue-queue {
      background: #161b22;
      padding: 20px;
      border-radius: 8px;
      border: 1px solid #30363d;
    }
    .issue-item {
      padding: 15px;
      border-bottom: 1px solid #30363d;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .issue-item:last-child { border-bottom: none; }
    .stage-badge {
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 0.85em;
      text-transform: uppercase;
      font-weight: 600;
    }
    .stage-ready { background: #1f6feb; }
    .stage-plan { background: #8957e5; }
    .stage-implement { background: #d29922; }
    .stage-verify { background: #da3633; }
    .stage-review { background: #f778ba; }
    .stage-integrate { background: #56d364; }
    .stage-done { background: #3fb950; }
    .progress-bar {
      width: 100%;
      height: 8px;
      background: #21262d;
      border-radius: 4px;
      overflow: hidden;
      margin-top: 10px;
    }
    .progress-fill {
      height: 100%;
      background: linear-gradient(90deg, #58a6ff, #1f6feb);
      transition: width 0.3s ease;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>🤖 ADLS Autonomous Loop</h1>
    <div>
      <span class="status-indicator healthy" id="status-indicator"></span>
      <span id="status-text">Healthy</span>
    </div>
  </div>

  <div class="metrics">
    <div class="metric-card">
      <div class="metric-label">Success Rate</div>
      <div class="metric-value" id="success-rate">--</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total Issues</div>
      <div class="metric-value" id="total-issues">--</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Avg Duration</div>
      <div class="metric-value" id="avg-duration">--</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total Cost</div>
      <div class="metric-value" id="total-cost">--</div>
    </div>
  </div>

  <div class="issue-queue">
    <h2>Issue Queue</h2>
    <div id="issue-list"></div>
  </div>

  <script>
    const ws = new WebSocket(`ws://${location.host}/ws`);

    ws.onopen = () => {
      console.log('Connected to ADLS');
      ws.send(JSON.stringify({ type: 'subscribe', channels: ['all'] }));
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);

      if (msg.type === 'init' || msg.type === 'issue:progress') {
        updateDashboard(msg.data);
      }

      if (msg.type === 'metrics:update') {
        updateMetrics(msg.data);
      }
    };

    function updateDashboard(state) {
      // Update metrics
      if (state.metrics) {
        document.getElementById('success-rate').textContent =
          `${(state.metrics.successRate * 100).toFixed(1)}%`;
        document.getElementById('total-issues').textContent =
          state.metrics.totalIssues || 0;
        document.getElementById('avg-duration').textContent =
          `${(state.metrics.avgDuration / 1000).toFixed(1)}s`;
        document.getElementById('total-cost').textContent =
          `$${state.metrics.totalCost.toFixed(2)}`;
      }

      // Update issue list
      if (state.queue) {
        const listEl = document.getElementById('issue-list');
        listEl.innerHTML = state.queue.map(issue => `
          <div class="issue-item">
            <div>
              <strong>#${issue.id}</strong> ${issue.title}
              <div class="progress-bar">
                <div class="progress-fill" style="width: ${getProgress(issue.state)}%"></div>
              </div>
            </div>
            <span class="stage-badge stage-${issue.state}">${issue.state}</span>
          </div>
        `).join('');
      }

      // Update health indicator
      const health = state.health || 'healthy';
      document.getElementById('status-indicator').className =
        `status-indicator ${health}`;
      document.getElementById('status-text').textContent =
        health.charAt(0).toUpperCase() + health.slice(1);
    }

    function getProgress(state) {
      const stages = ['ready', 'plan', 'implement', 'verify', 'review', 'integrate', 'done'];
      const index = stages.indexOf(state);
      return index >= 0 ? ((index + 1) / stages.length) * 100 : 0;
    }

    // Poll fallback if WebSocket fails
    setInterval(async () => {
      if (ws.readyState !== WebSocket.OPEN) {
        const res = await fetch('/api/status');
        const data = await res.json();
        updateDashboard(data);
      }
    }, 5000);
  </script>
</body>
</html>
```

**Pros:**
- ✅ Zero dependencies (ships with binary)
- ✅ Real-time updates via WebSocket
- ✅ Works offline
- ✅ ~100 lines of code

**Cons:**
- ❌ Limited interactivity
- ❌ Basic visualization
- ❌ Read-only monitoring

---

### Option 2: Interactive Web App (Recommended)

**Best for:** Full control over autonomous operations with modern UX

**Tech Stack:**
- **Frontend:** SvelteKit or Next.js
- **Backend:** Existing Bun orchestrator + REST API
- **Real-time:** WebSocket or Server-Sent Events
- **Deployment:** Bundled with CLI or separate Docker container

**Features:**
- ✅ Full CRUD for issues
- ✅ Manual stage progression
- ✅ Rollback control
- ✅ Log streaming
- ✅ Artifact viewer (screenshots, reports)
- ✅ Config editor
- ✅ Plugin management
- ✅ Analytics dashboard

**Structure:**

```
apps/
├── agent-loop/              # Existing CLI
│   └── src/
│       ├── api/             # NEW: REST API server
│       │   ├── server.ts    # Bun HTTP server
│       │   ├── routes.ts    # API endpoints
│       │   └── websocket.ts # Real-time events
│       └── main.ts          # CLI entry (now can start server)
│
└── web-ui/                  # NEW: Frontend app
    ├── src/
    │   ├── routes/
    │   │   ├── +page.svelte          # Dashboard
    │   │   ├── issues/
    │   │   │   ├── +page.svelte      # Issue list
    │   │   │   └── [id]/
    │   │   │       └── +page.svelte  # Issue detail
    │   │   ├── analytics/
    │   │   │   └── +page.svelte      # Metrics & charts
    │   │   └── settings/
    │   │       └── +page.svelte      # Config editor
    │   ├── lib/
    │   │   ├── api.ts                # API client
    │   │   ├── websocket.ts          # WebSocket manager
    │   │   └── stores.ts             # Svelte stores
    │   └── app.html
    ├── package.json
    └── vite.config.ts
```

**API Server (apps/agent-loop/src/api/server.ts):**

```typescript
import { serve } from "bun";
import type { Orchestrator } from "../orchestrator";

export function startApiServer(orchestrator: Orchestrator) {
  return serve({
    port: 3939,

    async fetch(req, server) {
      const url = new URL(req.url);

      // CORS for development
      if (req.method === "OPTIONS") {
        return new Response(null, {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
            "Access-Control-Allow-Headers": "Content-Type"
          }
        });
      }

      // WebSocket upgrade
      if (url.pathname === "/api/ws") {
        const success = server.upgrade(req);
        return success ? undefined : new Response("Upgrade failed", { status: 500 });
      }

      // REST routes
      const route = routes.find(r => r.pattern.test(url.pathname));
      if (!route) {
        return new Response("Not found", { status: 404 });
      }

      try {
        const response = await route.handler(req, orchestrator);
        return addCorsHeaders(response);
      } catch (error) {
        return Response.json(
          { error: error.message },
          { status: 500, headers: corsHeaders() }
        );
      }
    },

    websocket: createWebSocketHandler(orchestrator)
  });
}

const routes = [
  {
    pattern: /^\/api\/issues$/,
    handler: async (req: Request, orch: Orchestrator) => {
      if (req.method === "GET") {
        const issues = await orch.queue.getAllIssues();
        return Response.json(issues);
      }

      if (req.method === "POST") {
        const body = await req.json();
        const issue = await orch.queue.enqueue(body);
        return Response.json(issue, { status: 201 });
      }

      return new Response("Method not allowed", { status: 405 });
    }
  },
  {
    pattern: /^\/api\/issues\/(\d+)$/,
    handler: async (req: Request, orch: Orchestrator) => {
      const id = parseInt(req.url.match(/(\d+)$/)?.[1] || "0");

      if (req.method === "GET") {
        const issue = await orch.queue.getIssue(id);
        return Response.json(issue);
      }

      if (req.method === "DELETE") {
        await orch.queue.remove(id);
        return new Response(null, { status: 204 });
      }

      return new Response("Method not allowed", { status: 405 });
    }
  },
  {
    pattern: /^\/api\/issues\/(\d+)\/rollback$/,
    handler: async (req: Request, orch: Orchestrator) => {
      const id = parseInt(req.url.match(/(\d+)/)?.[1] || "0");
      const { checkpointId } = await req.json();

      await orch.rollback(id, checkpointId);
      return Response.json({ success: true });
    }
  },
  {
    pattern: /^\/api\/status$/,
    handler: async (req: Request, orch: Orchestrator) => {
      return Response.json({
        queue: orch.getQueueStatus(),
        health: orch.getHealth(),
        metrics: orch.getMetrics()
      });
    }
  },
  {
    pattern: /^\/api\/metrics$/,
    handler: async (req: Request, orch: Orchestrator) => {
      const url = new URL(req.url);
      const period = url.searchParams.get("period") || "24h";
      const metrics = await orch.getDetailedMetrics(period);
      return Response.json(metrics);
    }
  }
];

function addCorsHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(response.body, {
    status: response.status,
    headers
  });
}
```

**Frontend API Client (apps/web-ui/src/lib/api.ts):**

```typescript
const API_BASE = 'http://localhost:3939/api';

export class AdlsApi {
  async getIssues(): Promise<Issue[]> {
    const res = await fetch(`${API_BASE}/issues`);
    return res.json();
  }

  async getIssue(id: number): Promise<IssueDetail> {
    const res = await fetch(`${API_BASE}/issues/${id}`);
    return res.json();
  }

  async createIssue(issue: CreateIssueInput): Promise<Issue> {
    const res = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(issue)
    });
    return res.json();
  }

  async deleteIssue(id: number): Promise<void> {
    await fetch(`${API_BASE}/issues/${id}`, { method: 'DELETE' });
  }

  async rollbackIssue(id: number, checkpointId?: string): Promise<void> {
    await fetch(`${API_BASE}/issues/${id}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkpointId })
    });
  }

  async getStatus(): Promise<SystemStatus> {
    const res = await fetch(`${API_BASE}/status`);
    return res.json();
  }

  async getMetrics(period = '24h'): Promise<Metrics> {
    const res = await fetch(`${API_BASE}/metrics?period=${period}`);
    return res.json();
  }
}
```

**WebSocket Store (apps/web-ui/src/lib/websocket.ts):**

```typescript
import { writable } from 'svelte/store';

export const liveIssues = writable<Map<number, Issue>>(new Map());
export const liveMetrics = writable<Metrics | null>(null);

class AdlsWebSocket {
  private ws: WebSocket | null = null;
  private reconnectTimer: Timer | null = null;

  connect() {
    this.ws = new WebSocket('ws://localhost:3939/api/ws');

    this.ws.onopen = () => {
      console.log('🔌 Connected to ADLS');
      this.ws?.send(JSON.stringify({ type: 'subscribe', channels: ['all'] }));
    };

    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);

      switch (msg.type) {
        case 'issue:progress':
          liveIssues.update(map => {
            map.set(msg.data.id, msg.data);
            return new Map(map);
          });
          break;

        case 'metrics:update':
          liveMetrics.set(msg.data);
          break;
      }
    };

    this.ws.onclose = () => {
      console.log('🔌 Disconnected, reconnecting in 5s...');
      this.reconnectTimer = setTimeout(() => this.connect(), 5000);
    };
  }

  disconnect() {
    this.ws?.close();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
  }
}

export const adlsWebSocket = new AdlsWebSocket();
```

**Dashboard Component (apps/web-ui/src/routes/+page.svelte):**

```svelte
<script lang="ts">
  import { onMount } from 'svelte';
  import { AdlsApi } from '$lib/api';
  import { liveIssues, liveMetrics, adlsWebSocket } from '$lib/websocket';

  const api = new AdlsApi();

  let status: SystemStatus | null = null;

  onMount(async () => {
    status = await api.getStatus();
    adlsWebSocket.connect();

    return () => adlsWebSocket.disconnect();
  });

  $: issues = Array.from($liveIssues.values());
</script>

<div class="dashboard">
  <header>
    <h1>🤖 ADLS Autonomous Loop</h1>
    <div class="status">
      <span class="indicator {status?.health}" />
      {status?.health}
    </div>
  </header>

  <div class="metrics">
    {#if $liveMetrics}
      <div class="metric-card">
        <span class="label">Success Rate</span>
        <span class="value">{($liveMetrics.successRate * 100).toFixed(1)}%</span>
      </div>
      <div class="metric-card">
        <span class="label">Total Cost</span>
        <span class="value">${$liveMetrics.totalCost.toFixed(2)}</span>
      </div>
    {/if}
  </div>

  <div class="issue-list">
    <h2>Active Issues</h2>
    {#each issues as issue}
      <div class="issue-card">
        <a href="/issues/{issue.id}">
          <strong>#{issue.id}</strong> {issue.title}
        </a>
        <span class="badge {issue.state}">{issue.state}</span>
      </div>
    {/each}
  </div>
</div>

<style>
  .dashboard {
    max-width: 1400px;
    margin: 0 auto;
    padding: 2rem;
  }

  header {
    display: flex;
    justify-content: space-between;
    margin-bottom: 2rem;
  }

  .metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 1rem;
    margin-bottom: 2rem;
  }

  .metric-card {
    background: var(--card-bg);
    padding: 1.5rem;
    border-radius: 8px;
  }
</style>
```

**Pros:**
- ✅ Modern, responsive UI
- ✅ Full CRUD operations
- ✅ Real-time updates
- ✅ Rich data visualization
- ✅ Easy to extend

**Cons:**
- ❌ Requires build step
- ❌ More complex deployment
- ❌ Additional dependencies

---

### Option 3: GitHub App Integration (Cloud-Native)

**Best for:** Teams already using GitHub heavily

**Tech Stack:**
- **Backend:** Cloudflare Workers or Vercel Edge
- **Frontend:** Next.js deployed to Vercel
- **Database:** Turso (SQLite) or Supabase
- **Auth:** GitHub OAuth
- **Webhooks:** GitHub App webhooks

**Features:**
- ✅ Install via GitHub Marketplace
- ✅ Automatic issue discovery from repos
- ✅ In-line PR comments from validation
- ✅ GitHub Actions integration
- ✅ Multi-repo support
- ✅ Team permissions via GitHub

**Architecture:**

```
┌─────────────┐
│   GitHub    │
│   Webhooks  │
└──────┬──────┘
       │
       v
┌─────────────────┐
│  Edge Workers   │ <- Handle webhooks, queue issues
│  (Cloudflare)   │
└─────────┬───────┘
          │
          v
┌─────────────────┐
│  Queue (Turso)  │ <- SQLite at edge
└─────────┬───────┘
          │
          v
┌─────────────────┐
│  Agent Runner   │ <- Your CLI binary in container
│  (Fly.io/Railway)│
└─────────┬───────┘
          │
          v
┌─────────────────┐
│  GitHub API     │ <- Post comments, create PRs
└─────────────────┘
```

**Pros:**
- ✅ Seamless GitHub integration
- ✅ No separate UI to maintain
- ✅ Scalable cloud infrastructure
- ✅ OAuth authentication built-in

**Cons:**
- ❌ Requires cloud deployment
- ❌ Monthly hosting costs
- ❌ More complex architecture
- ❌ Locked to GitHub ecosystem

---

## Recommendation

**For immediate use:** Start with **Option 1 (Dashboard)** - adds monitoring with minimal code

**For production:** Build **Option 2 (Web App)** - full control with modern UX

**For SaaS:** Implement **Option 3 (GitHub App)** - enterprise-ready integration

## Next Steps

1. **Add dashboard server to CLI:**
   ```bash
   # Create apps/agent-loop/src/api/server.ts
   # Update main.ts to start server with --server flag
   ./agent-loop --server --port 3939
   ```

2. **Build frontend app:**
   ```bash
   bun create svelte@latest apps/web-ui
   cd apps/web-ui
   bun install
   bun run dev
   ```

3. **Update standalone bundle:**
   ```bash
   # Optionally bundle web UI assets into binary
   bun run package:agent --with-ui
   ```

Would you like me to implement any of these options?
