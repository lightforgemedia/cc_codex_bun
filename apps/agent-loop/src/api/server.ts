/**
 * Real-time monitoring dashboard server
 * Provides HTTP + WebSocket interface for live issue tracking
 */

import { serve, type Server, type ServerWebSocket } from "bun";
import type { Issue, IssueMetadata, IssueState } from "@adls/core/types";
import type { Orchestrator } from "../orchestrator";
import { DASHBOARD_HTML } from "./dashboard";

interface WebSocketData {
  clientId: string;
  subscriptions: Set<string>;
}

export class DashboardServer {
  private server: Server<WebSocketData> | null = null;
  private clients = new Map<string, ServerWebSocket<WebSocketData>>();
  private nextClientId = 1;

  constructor(private orchestrator: Orchestrator) {}

  /**
   * Convenience accessor for orchestrator queue.
   */
  private getQueue() {
    return this.orchestrator.getQueue();
  }

  /**
   * Find the first issue that references a given file path.
   */
  private findIssueByFilePath(filePath: string): Issue | null {
    const issues = this.getQueue().getAllIssues();
    return issues.find(issue =>
      Array.isArray(issue.metadata.files) &&
      issue.metadata.files.includes(filePath)
    ) || null;
  }

  start(port = 3939, host = "127.0.0.1"): number {
    this.server = serve<WebSocketData>({
      port,
      hostname: host,

      fetch: (req, server: Server<WebSocketData>) => {
        const url = new URL(req.url);

        // CORS headers for development
        const corsHeaders = {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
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

        // REST API: Issue detail by ID
        if (url.pathname.startsWith("/api/issues/")) {
          const parts = url.pathname.split("/");
          const issueId = parseInt(parts[3], 10);

          if (isNaN(issueId)) {
            return new Response("Invalid issue ID", { status: 400, headers: corsHeaders });
          }

          // DELETE /api/issues/:id - Remove issue from queue
          if (parts.length === 4 && req.method === "DELETE") {
            return this.handleIssueDelete(issueId, corsHeaders);
          }

          // PUT /api/issues/:id/metadata - Update issue metadata
          if (parts.length > 4 && parts[4] === "metadata" && req.method === "PUT") {
            return this.handleMetadataUpdate(issueId, req, corsHeaders);
          }

          // POST /api/issues/:id/retry|block|unblock - Control issue state
          if (parts.length > 4 && req.method === "POST") {
            const action = parts[4];
            if (action === "retry" || action === "block" || action === "unblock") {
              return this.handleIssueAction(issueId, action, req, corsHeaders);
            }
          }

          // Sub-routes for specific issue data
          if (parts.length > 4) {
            const subRoute = parts[4];
            return this.handleIssueSubRoute(issueId, subRoute, corsHeaders);
          }

          // Full issue detail
          const issue = this.getQueue().getIssue(issueId);
          if (!issue) {
            return new Response("Issue not found", { status: 404, headers: corsHeaders });
          }

          return Response.json(issue, { headers: corsHeaders });
        }

        // REST API: File viewer/editor
        if (url.pathname.startsWith("/api/files/")) {
          const filePath = decodeURIComponent(url.pathname.substring(11)); // Remove "/api/files/"

          if (req.method === "GET") {
            return this.handleFileRead(filePath, corsHeaders);
          }

          if (req.method === "PUT") {
            return this.handleFileWrite(filePath, req, corsHeaders);
          }

          return new Response("Method not allowed", { status: 405, headers: corsHeaders });
        }

        return new Response("Not found", { status: 404, headers: corsHeaders });
      },

      websocket: {
        open: (ws: ServerWebSocket<WebSocketData>) => {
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

        message: (ws: ServerWebSocket<WebSocketData>, message) => {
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

        close: (ws: ServerWebSocket<WebSocketData>) => {
          const { clientId } = ws.data;
          this.clients.delete(clientId);
          console.log(`   📡 Dashboard client disconnected: ${clientId}`);
        },
      },
    });

    const actualPort = this.server.port;
    const hostLabel = host === "127.0.0.1" ? "localhost" : host;

    console.log(`\n📊 Dashboard server started: http://${hostLabel}:${actualPort}`);
    console.log(`   WebSocket: ws://${hostLabel}:${actualPort}/ws`);
    console.log(`   API: http://${hostLabel}:${actualPort}/api/status\n`);

    return actualPort;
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
  public getStatus() {
    const issues = this.getQueue().getAllIssues();
    const byState = {
      ready: 0,
      plan: 0,
      implement: 0,
      verify: 0,
      review: 0,
      integrate: 0,
      done: 0,
      failed: 0,
      blocked: 0,
    };

    for (const issue of issues) {
      if (issue.state in byState) {
        byState[issue.state as keyof typeof byState]++;
      }
    }

    return {
      queue: {
        total: issues.length,
        byState,
        pending: byState.ready + byState.plan + byState.implement +
                 byState.verify + byState.review + byState.integrate,
        processing: byState.plan + byState.implement + byState.verify + byState.review,
        completed: byState.done,
        failed: byState.failed,
      },
      health: this.getHealth(),
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get all issues
   */
  public getIssues() {
    return this.getQueue().getAllIssues();
  }

  /**
   * Get system metrics
   */
  public getMetrics() {
    const issues = this.getQueue().getAllIssues();
    const total = issues.length;
    const completed = issues.filter(i => i.state === "done").length;
    const failed = issues.filter(i => i.state === "failed").length;

    const durations = issues
      .filter(i => i.state === "done" && i.metadata.stageTimestamps)
      .map(i => {
        const timestamps = (i.metadata.stageTimestamps ?? {}) as Record<string, string>;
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
  public getHealth(): "healthy" | "degraded" | "unhealthy" {
    const issues = this.getQueue().getAllIssues();
    const total = issues.length;
    const failed = issues.filter(i => i.state === "failed").length;
    const failureRate = total > 0 ? failed / total : 0;

    if (failureRate > 0.3) return "unhealthy";
    if (failureRate > 0.1) return "degraded";
    return "healthy";
  }

  /**
   * Handle issue sub-routes for drill-down data
   */
  private handleIssueSubRoute(issueId: number, subRoute: string, corsHeaders: Record<string, string>): Response {
    const issue = this.getQueue().getIssue(issueId);
    if (!issue) {
      return new Response("Issue not found", { status: 404, headers: corsHeaders });
    }

    switch (subRoute) {
      case "plan":
        return Response.json({
          plan: issue.metadata.plan,
          planJson: issue.metadata.planJson,
          filesToCreate: issue.metadata.filesToCreate || [],
          filesToModify: issue.metadata.filesToModify || [],
          acceptanceCriteria: issue.metadata.acceptanceCriteria || [],
          complexity: issue.metadata.complexity,
          estimatedTime: issue.metadata.estimatedTime
        }, { headers: corsHeaders });

      case "code":
        return Response.json({
          files: issue.metadata.files || [],
          generator: issue.metadata.generator,
          codeGenerationSummary: issue.metadata.codeGenerationSummary,
          codeGenerationNotes: issue.metadata.codeGenerationNotes || []
        }, { headers: corsHeaders });

      case "validation":
        return Response.json({
          verify: {
            passed: issue.metadata.verifyPassed,
            results: issue.metadata.validationResults || [],
            findings: issue.metadata.verifyFindings || []
          },
          review: {
            passed: issue.metadata.reviewPassed,
            findings: issue.metadata.reviewFindings || []
          }
        }, { headers: corsHeaders });

      case "pr":
        return Response.json({
          title: issue.metadata.prTitle,
          body: issue.metadata.prBody,
          number: issue.metadata.prNumber,
          url: issue.metadata.prUrl,
          readyForPR: issue.metadata.readyForPR,
          riskScore: issue.metadata.riskScore,
          autoMerged: issue.metadata.autoMerged,
          autoMergeReason: issue.metadata.autoMergeReason,
          autoMergeError: issue.metadata.autoMergeError
        }, { headers: corsHeaders });

      case "timeline":
        const timestamps = (issue.metadata.stageTimestamps ?? {}) as Record<string, string>;
        const timeline = Object.entries(timestamps).map(([state, timestamp]) => ({
          state,
          timestamp,
          ago: this.timeAgo(timestamp)
        }));
        return Response.json({ timeline }, { headers: corsHeaders });

      case "findings":
        const allFindings = [
          ...(issue.metadata.verifyFindings || []),
          ...(issue.metadata.reviewFindings || [])
        ];
        return Response.json({ findings: allFindings }, { headers: corsHeaders });

      default:
        return new Response("Unknown sub-route", { status: 404, headers: corsHeaders });
    }
  }

  /**
   * Convert timestamp to relative time
   */
  private timeAgo(timestamp: string): string {
    const now = new Date();
    const then = new Date(timestamp);
    const seconds = Math.floor((now.getTime() - then.getTime()) / 1000);

    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  /**
   * Security check for file paths
   * Only allow reading/writing files in safe directories
   */
  private isSafeFilePath(filePath: string): boolean {
    // Prevent directory traversal
    if (filePath.includes("..")) return false;
    if (filePath.startsWith("/")) return false;
    if (filePath.includes("~")) return false;

    // Block sensitive files
    const blockedPatterns = [
      /\.env/i,
      /\.git\//,
      /\.ssh\//,
      /credentials/i,
      /password/i,
      /secret/i,
      /\.key$/i,
      /\.pem$/i,
      /node_modules\//,
      /package-lock\.json$/,
      /bun\.lockb$/,
    ];

    for (const pattern of blockedPatterns) {
      if (pattern.test(filePath)) return false;
    }

    // Only allow certain directories
    const allowedPrefixes = [
      "examples/",
      "apps/",
      "packages/",
      "docs/",
      "scripts/",
      ".agent-loop/",
    ];

    return allowedPrefixes.some(prefix => filePath.startsWith(prefix));
  }

  /**
   * Get file extension for syntax highlighting
   */
  private getFileMode(filePath: string): string {
    const ext = filePath.split('.').pop()?.toLowerCase();
    const modeMap: Record<string, string> = {
      'ts': 'typescript',
      'tsx': 'typescript',
      'js': 'javascript',
      'jsx': 'javascript',
      'json': 'json',
      'md': 'markdown',
      'html': 'html',
      'css': 'css',
      'yaml': 'yaml',
      'yml': 'yaml',
      'sh': 'sh',
      'bash': 'sh',
      'py': 'python',
      'go': 'golang',
      'rs': 'rust',
      'toml': 'toml',
      'sql': 'sql',
    };
    return modeMap[ext || ''] || 'text';
  }

  /**
   * Handle file read requests
   */
  private async handleFileRead(filePath: string, corsHeaders: Record<string, string>): Promise<Response> {
    if (!this.isSafeFilePath(filePath)) {
      return new Response("Access denied: unsafe file path", { status: 403, headers: corsHeaders });
    }

    try {
      const fs = await import("node:fs/promises");
      const path = await import("node:path");
      const fullPath = path.resolve(process.cwd(), filePath);

      // Check if file exists
      try {
        await fs.access(fullPath);
      } catch {
        return new Response("File not found", { status: 404, headers: corsHeaders });
      }

      const content = await fs.readFile(fullPath, "utf-8");
      const mode = this.getFileMode(filePath);

      return Response.json({
        path: filePath,
        content,
        mode,
        size: content.length,
      }, { headers: corsHeaders });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return new Response(`Error reading file: ${message}`, { status: 500, headers: corsHeaders });
    }
  }

  /**
   * Handle file write requests
   */
  private async handleFileWrite(filePath: string, req: Request, corsHeaders: Record<string, string>): Promise<Response> {
    if (!this.isSafeFilePath(filePath)) {
      return new Response("Access denied: unsafe file path", { status: 403, headers: corsHeaders });
    }

    try {
      const body = await req.json() as { content: string };
      if (!body || typeof body.content !== 'string') {
        return new Response("Invalid request body", { status: 400, headers: corsHeaders });
      }

      const fs = await import("node:fs/promises");
      const path = await import("node:path");
      const fullPath = path.resolve(process.cwd(), filePath);

      // Ensure directory exists
      const dir = path.dirname(fullPath);
      await fs.mkdir(dir, { recursive: true });

      // Write file
      await fs.writeFile(fullPath, body.content, "utf-8");

      const relatedIssue = this.findIssueByFilePath(filePath);
      let action:
        | { issueId: number; success: boolean; message: string; state?: IssueState }
        | null = null;

      if (relatedIssue) {
        const result = await this.orchestrator.revalidateIssue(relatedIssue.id, {
          reason: `File edited via dashboard: ${filePath}`
        });
        action = {
          issueId: relatedIssue.id,
          success: result.success,
          message: result.message,
          state: result.state
        };
      }

      return Response.json({
        success: true,
        path: filePath,
        size: body.content.length,
        action
      }, { headers: corsHeaders });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return new Response(`Error writing file: ${message}`, { status: 500, headers: corsHeaders });
    }
  }

  /**
   * Handle metadata update requests
   */
  private async handleMetadataUpdate(issueId: number, req: Request, corsHeaders: Record<string, string>): Promise<Response> {
    const queue = this.getQueue();
    const issue = queue.getIssue(issueId);
    if (!issue) {
      return new Response("Issue not found", { status: 404, headers: corsHeaders });
    }

    try {
      const body = await req.json() as { field: string; value: any };
      if (!body || typeof body.field !== 'string') {
        return new Response("Invalid request body", { status: 400, headers: corsHeaders });
      }

      // Allowlist of editable metadata fields
      const editableFields = [
        'plan',
        'prTitle',
        'prBody',
        'codeGenerationSummary',
      ];

      if (!editableFields.includes(body.field)) {
        return new Response(`Field '${body.field}' is not editable`, { status: 403, headers: corsHeaders });
      }

      const updated = queue.updateMetadata(issueId, {
        [body.field]: body.value
      } as Partial<IssueMetadata>);

      if (!updated) {
        return new Response("Failed to update metadata", { status: 500, headers: corsHeaders });
      }

      const actions: Array<{
        type: "retry" | "prUpdate";
        success: boolean;
        message: string;
        state?: IssueState;
      }> = [];

      if (body.field === "plan") {
        const result = await this.orchestrator.retryIssue(issueId, {
          resetToStage: "plan",
          reason: "Plan edited via dashboard"
        });
        actions.push({
          type: "retry",
          success: result.success,
          message: result.message,
          state: result.state
        });
      }

      if (body.field === "prTitle" || body.field === "prBody") {
        const result = await this.orchestrator.updatePullRequest(issueId);
        actions.push({
          type: "prUpdate",
          success: result.success,
          message: result.message
        });
      }

      if (body.field === "codeGenerationSummary") {
        const result = await this.orchestrator.retryIssue(issueId, {
          resetToStage: "implement",
          reason: "Code generation summary edited via dashboard"
        });
        actions.push({
          type: "retry",
          success: result.success,
          message: result.message,
          state: result.state
        });
      }

      return Response.json({
        success: true,
        field: body.field,
        value: body.value,
        actions
      }, { headers: corsHeaders });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return new Response(`Error updating metadata: ${message}`, { status: 500, headers: corsHeaders });
    }
  }

  /**
   * Handle issue state/action requests
   */
  private async handleIssueAction(
    issueId: number,
    action: "retry" | "block" | "unblock",
    req: Request,
    corsHeaders: Record<string, string>
  ): Promise<Response> {
    const queue = this.getQueue();
    const issue = queue.getIssue(issueId);
    const resettableStages: IssueState[] = ["ready", "plan", "implement", "verify", "review", "integrate"];
    if (!issue) {
      return new Response("Issue not found", { status: 404, headers: corsHeaders });
    }

    try {
      let payload: { resetToStage?: string } = {};
      try {
        payload = await req.json() as { resetToStage?: string };
      } catch {
        // Ignore body parsing errors (treat as empty payload)
        payload = {};
      }

      if (action === "retry") {
        const desiredStage = (payload.resetToStage as IssueState | undefined) ?? "ready";
        const result = await this.orchestrator.retryIssue(issueId, {
          resetToStage: desiredStage,
          reason: "Manual retry from dashboard"
        });

        if (!result.success) {
          return new Response(result.message, { status: 400, headers: corsHeaders });
        }

        return Response.json({
          success: true,
          state: result.state,
          message: result.message
        }, { headers: corsHeaders });
      }

      if (action === "block") {
        if (!resettableStages.includes(issue.state)) {
          return new Response("Issue cannot be blocked in its current state", { status: 400, headers: corsHeaders });
        }

        queue.updateState(issueId, "blocked", undefined, { force: true });

        return Response.json({
          success: true,
          state: "blocked",
          message: "Issue manually blocked"
        }, { headers: corsHeaders });
      }

      if (action === "unblock") {
        if (issue.state !== "blocked") {
          return new Response("Issue is not blocked", { status: 400, headers: corsHeaders });
        }

        const desiredStage = (payload.resetToStage as IssueState | undefined) ?? "ready";
        const result = await this.orchestrator.retryIssue(issueId, {
          resetToStage: desiredStage,
          reason: "Issue unblocked via dashboard"
        });

        if (!result.success) {
          return new Response(result.message, { status: 400, headers: corsHeaders });
        }

        return Response.json({
          success: true,
          state: result.state,
          message: result.message
        }, { headers: corsHeaders });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return new Response(`Error performing action: ${message}`, { status: 500, headers: corsHeaders });
    }

    return new Response("Unknown action", { status: 400, headers: corsHeaders });
  }

  /**
   * Handle issue deletion
   */
  private handleIssueDelete(issueId: number, corsHeaders: Record<string, string>): Response {
    const queue = this.getQueue();
    const issue = queue.getIssue(issueId);
    if (!issue) {
      return new Response("Issue not found", { status: 404, headers: corsHeaders });
    }

    const removed = queue.removeIssue(issueId);
    if (!removed) {
      return new Response("Failed to remove issue", { status: 500, headers: corsHeaders });
    }

    return Response.json({ success: true, id: issueId }, { headers: corsHeaders });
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
  const queue = orchestrator.getQueue();
  const originalUpdateState = queue.updateState.bind(queue);
  queue.updateState = (issueId: number, newState: IssueState, metadata?: Partial<IssueMetadata>) => {
    const result = originalUpdateState(issueId, newState, metadata);

    // Broadcast update
    const issue = queue.getIssue(issueId);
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
      queue: dashboard.getStatus().queue,
      metrics: dashboard.getMetrics(),
      health: dashboard.getHealth(),
    });
  }, 5000); // Every 5 seconds
}
