/**
 * Real-time monitoring dashboard server
 * Provides HTTP + WebSocket interface for live issue tracking
 */

import { serve, type Server, type ServerWebSocket } from "bun";
import type { Orchestrator } from "../orchestrator";
import { DASHBOARD_HTML } from "./dashboard";

interface WebSocketData {
  clientId: string;
  subscriptions: Set<string>;
}

export class DashboardServer {
  private server: Server | null = null;
  private clients = new Map<string, ServerWebSocket<WebSocketData>>();
  private nextClientId = 1;

  constructor(private orchestrator: Orchestrator) {}

  start(port = 3939): void {
    this.server = serve({
      port,

      fetch: (req, server) => {
        const url = new URL(req.url);

        // CORS headers for development
        const corsHeaders = {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        };

        if (req.method === "OPTIONS") {
          return new Response(null, { headers: corsHeaders });
        }

        // Dashboard HTML
        if (url.pathname === "/" || url.pathname === "/dashboard") {
          return new Response(DASHBOARD_HTML, {
            headers: { ...corsHeaders, "Content-Type": "text/html" },
          });
        }

        // WebSocket upgrade
        if (url.pathname === "/ws") {
          const clientId = `client-${this.nextClientId++}`;
          const upgraded = server.upgrade(req, {
            data: {
              clientId,
              subscriptions: new Set(["all"]),
            },
          });

          if (!upgraded) {
            return new Response("WebSocket upgrade failed", { status: 500 });
          }

          return undefined; // Upgrade successful
        }

        // REST API: System status
        if (url.pathname === "/api/status") {
          return Response.json(this.getStatus(), { headers: corsHeaders });
        }

        // REST API: Issue list
        if (url.pathname === "/api/issues") {
          return Response.json(this.getIssues(), { headers: corsHeaders });
        }

        // REST API: Metrics
        if (url.pathname === "/api/metrics") {
          return Response.json(this.getMetrics(), { headers: corsHeaders });
        }

        return new Response("Not found", { status: 404, headers: corsHeaders });
      },

      websocket: {
        open: (ws) => {
          const { clientId } = ws.data;
          this.clients.set(clientId, ws);
          console.log(`   📡 Dashboard client connected: ${clientId}`);

          // Send initial state
          ws.send(JSON.stringify({
            type: "init",
            data: {
              queue: this.getIssues(),
              metrics: this.getMetrics(),
              health: this.getHealth(),
            },
          }));
        },

        message: (ws, message) => {
          try {
            const msg = JSON.parse(message as string);

            if (msg.type === "subscribe") {
              const channels = msg.channels as string[];
              for (const channel of channels) {
                ws.data.subscriptions.add(channel);
              }
            }

            if (msg.type === "unsubscribe") {
              const channels = msg.channels as string[];
              for (const channel of channels) {
                ws.data.subscriptions.delete(channel);
              }
            }
          } catch (error) {
            console.error("WebSocket message error:", error);
          }
        },

        close: (ws) => {
          const { clientId } = ws.data;
          this.clients.delete(clientId);
          console.log(`   📡 Dashboard client disconnected: ${clientId}`);
        },
      },
    });

    console.log(`\n📊 Dashboard server started: http://localhost:${port}`);
    console.log(`   WebSocket: ws://localhost:${port}/ws`);
    console.log(`   API: http://localhost:${port}/api/status\n`);
  }

  stop(): void {
    if (this.server) {
      this.server.stop();
      this.server = null;
      console.log("📊 Dashboard server stopped");
    }
  }

  /**
   * Broadcast event to subscribed clients
   */
  broadcast(event: string, data: any, channel = "all"): void {
    const message = JSON.stringify({ type: event, data });

    for (const [clientId, ws] of this.clients) {
      if (ws.data.subscriptions.has(channel) || ws.data.subscriptions.has("all")) {
        try {
          ws.send(message);
        } catch (error) {
          console.error(`Failed to send to ${clientId}:`, error);
          this.clients.delete(clientId);
        }
      }
    }
  }

  /**
   * Get current system status
   */
  private getStatus() {
    const queueStats = this.orchestrator.queue.getStatistics();

    return {
      queue: {
        total: queueStats.total,
        byState: queueStats.byState,
        pending: queueStats.byState.ready + queueStats.byState.plan +
                 queueStats.byState.implement + queueStats.byState.verify +
                 queueStats.byState.review + queueStats.byState.integrate,
        processing: queueStats.byState.plan + queueStats.byState.implement +
                    queueStats.byState.verify + queueStats.byState.review,
        completed: queueStats.byState.done,
        failed: queueStats.byState.failed,
      },
      health: this.getHealth(),
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get all issues
   */
  private getIssues() {
    return this.orchestrator.queue.getAllIssues();
  }

  /**
   * Get system metrics
   */
  private getMetrics() {
    const issues = this.orchestrator.queue.getAllIssues();
    const total = issues.length;
    const completed = issues.filter(i => i.state === "done").length;
    const failed = issues.filter(i => i.state === "failed").length;

    const durations = issues
      .filter(i => i.state === "done" && i.metadata.stageTimestamps)
      .map(i => {
        const timestamps = i.metadata.stageTimestamps || {};
        const start = timestamps.ready || timestamps.plan;
        const end = timestamps.done;
        if (!start || !end) return 0;
        return new Date(end).getTime() - new Date(start).getTime();
      })
      .filter(d => d > 0);

    const avgDuration = durations.length > 0
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : 0;

    return {
      totalIssues: total,
      completedIssues: completed,
      failedIssues: failed,
      successRate: total > 0 ? completed / total : 0,
      avgDuration: Math.round(avgDuration / 1000), // seconds
      totalCost: 0, // TODO: Track API costs
    };
  }

  /**
   * Get system health status
   */
  private getHealth(): "healthy" | "degraded" | "unhealthy" {
    const stats = this.orchestrator.queue.getStatistics();
    const failureRate = stats.total > 0 ? stats.byState.failed / stats.total : 0;

    if (failureRate > 0.3) return "unhealthy";
    if (failureRate > 0.1) return "degraded";
    return "healthy";
  }
}

/**
 * Hook into orchestrator to broadcast state changes
 */
export function attachDashboardBroadcasts(
  orchestrator: Orchestrator,
  dashboard: DashboardServer
): void {
  // Broadcast on issue state changes
  const originalUpdateState = orchestrator.queue.updateState.bind(orchestrator.queue);
  orchestrator.queue.updateState = (issueId: number, newState: string) => {
    const result = originalUpdateState(issueId, newState);

    // Broadcast update
    const issue = orchestrator.queue.getIssue(issueId);
    if (issue) {
      dashboard.broadcast("issue:progress", {
        id: issueId,
        state: newState,
        issue,
      });
    }

    return result;
  };

  // Broadcast metrics updates periodically
  setInterval(() => {
    dashboard.broadcast("metrics:update", {
      queue: dashboard["getStatus"]().queue,
      metrics: dashboard["getMetrics"](),
      health: dashboard["getHealth"](),
    });
  }, 5000); // Every 5 seconds
}
