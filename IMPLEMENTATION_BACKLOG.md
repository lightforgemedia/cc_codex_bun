# ADLS Implementation Backlog

**Generated:** 2025-10-09
**Priority Scoring:** CRITICAL (1-3) → HIGH (4-6) → MEDIUM (7-10) → LOW (11+)
**Effort Scale:** XS (<2h) | S (2-4h) | M (4-8h) | L (8-16h) | XL (16+h)

---

## Summary Statistics

- **Total Items:** 24
- **Critical Priority:** 3 items (15h effort)
- **High Priority:** 5 items (16h effort)
- **Medium Priority:** 8 items (29h effort)
- **Low Priority:** 8 items (22h effort)
- **Total Effort:** ~82 hours (~2-3 weeks for 1 developer)

---

## CRITICAL PRIORITY (Must Have for Production) 🔴

### 1. RollbackManager Implementation [PRIORITY: 1] 🔴

**Effort:** M (6-8 hours)
**Impact:** ⚠️ **BLOCKS PRODUCTION DEPLOYMENT** - Data loss risk without rollback

**Problem:**
- Failed changes persist with no automatic recovery
- No git snapshots before risky operations
- Manual cleanup required after failures

**Requirements:**
- Create git commit/tag before each stage
- Auto-rollback on critical failures (test failures >10%, coverage drops >5%)
- Rollback point metadata (timestamp, state, confidence score)
- Manual rollback CLI command

**Acceptance Criteria:**
- [ ] Git snapshot created before implement/verify/review stages
- [ ] Automatic rollback on test failure threshold
- [ ] Rollback history persisted (last 10 snapshots)
- [ ] `adls rollback <issue-id>` command works
- [ ] Tests validate rollback restores previous state

**Implementation Guide:**
```typescript
// packages/core/src/rollback-manager.ts
export class RollbackManager {
  createSnapshot(issueId: number, stage: IssueState): Promise<SnapshotId>
  rollback(snapshotId: SnapshotId): Promise<void>
  cleanup(olderThan: Date): Promise<void>
}

interface Snapshot {
  id: string;
  issueId: number;
  stage: IssueState;
  gitCommit: string;
  gitTag: string;
  timestamp: string;
  files: string[];
  metadata: Record<string, any>;
}
```

**Files to Create:**
- `packages/core/src/rollback-manager.ts`
- `tests/rollback-manager.test.ts`

**Dependencies:** Git CLI

---

### 2. Cost Tracking & Budget Enforcement [PRIORITY: 2] 🔴

**Effort:** S (2-3 hours)
**Impact:** ⚠️ **FINANCIAL RISK** - No visibility into API costs

**Problem:**
- No tracking of token usage per issue
- No budget limits enforced
- Can't measure cost efficiency

**Requirements:**
- Track tokens for Claude SDK calls (input + output)
- Track tokens for Codex CLI calls (estimated from response length)
- Accumulate costs in issue metadata
- Enforce per-issue budget limit (default $1.00)
- Enforce daily/monthly budget limits
- Report cost statistics

**Acceptance Criteria:**
- [ ] Token counts stored in metadata for each plugin call
- [ ] Cost calculated per issue (PLAN + IMPLEMENT + REVIEW)
- [ ] Budget exceeded → stop processing, log warning
- [ ] `adls stats costs` shows spending breakdown
- [ ] Tests validate cost tracking accuracy

**Implementation Guide:**
```typescript
// packages/core/src/cost-tracker.ts
export class CostTracker {
  private costs: Map<number, IssueCost> = new Map();

  recordUsage(issueId: number, plugin: string, tokens: TokenUsage): void
  getTotalCost(issueId: number): number
  checkBudget(issueId: number): boolean
  getStats(): CostStatistics
}

interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  model: string;
  costUSD: number;
}

interface IssueCost {
  issueId: number;
  stages: Record<string, TokenUsage[]>;
  totalCostUSD: number;
  budgetUSD: number;
}
```

**Files to Create:**
- `packages/core/src/cost-tracker.ts`
- `tests/cost-tracker.test.ts`

**Integration Points:**
- Modify `PlannerPlugin` to return token counts
- Modify `CodexCodeGeneratorPlugin` to return token counts
- Modify `CodexReviewPlugin` to return token counts
- Add cost checks in `Orchestrator.processIssue()`

---

### 3. File Locking for Queue Persistence [PRIORITY: 3] 🔴

**Effort:** XS (1-2 hours)
**Impact:** ⚠️ **DATA CORRUPTION RISK** - Multiple orchestrators can conflict

**Problem:**
- No file locking on `queue-state.json`
- Concurrent writes can corrupt queue
- No atomic operations for persistence

**Requirements:**
- File-based locking mechanism
- Atomic write operations
- Lock timeout and retry
- Graceful handling of stale locks

**Acceptance Criteria:**
- [ ] Queue saves use atomic write (write to temp, rename)
- [ ] Lock file prevents concurrent writes
- [ ] Stale locks detected and cleaned (>5 min old)
- [ ] Tests validate concurrent access safety

**Implementation Guide:**
```typescript
// packages/core/src/file-lock.ts
export class FileLock {
  constructor(private lockPath: string) {}

  async acquire(timeout: number = 5000): Promise<void>
  async release(): Promise<void>
  isStale(): boolean
}

// Modify IssueQueue.save()
private async save(): Promise<void> {
  const lock = new FileLock(`${this.config.persistencePath}.lock`);
  await lock.acquire();
  try {
    // Write to temp file
    const tempPath = `${this.config.persistencePath}.tmp`;
    writeFileSync(tempPath, data);

    // Atomic rename
    renameSync(tempPath, this.config.persistencePath);
  } finally {
    await lock.release();
  }
}
```

**Files to Modify:**
- `packages/core/src/issue-queue.ts`

**Files to Create:**
- `packages/core/src/file-lock.ts`
- `tests/file-lock.test.ts`

---

## HIGH PRIORITY (Production Hardening) 🟠

### 4. DependencyGraph Implementation [PRIORITY: 4] 🟠

**Effort:** M (5-6 hours)
**Impact:** Enables parallel processing, prevents dependency conflicts

**Problem:**
- `blocks`/`depends-on` relationships not enforced
- Can't process independent issues in parallel
- No cycle detection

**Requirements:**
- Parse dependency relationships from issue labels/body
- Build directed acyclic graph (DAG)
- Cycle detection with clear error messages
- Block issues until dependencies complete
- Unblock dependent issues automatically

**Acceptance Criteria:**
- [ ] Issues with `depends-on: #123` blocked until #123 done
- [ ] Issues with `blocks: #456` automatically unblock #456 when done
- [ ] Circular dependencies detected and reported
- [ ] `adls queue graph` visualizes dependency tree
- [ ] Tests validate all dependency scenarios

**Implementation Guide:**
```typescript
// packages/core/src/dependency-graph.ts
export class DependencyGraph {
  private nodes: Map<number, GraphNode> = new Map();
  private edges: Map<number, number[]> = new Map();

  addIssue(issue: Issue): void
  addDependency(issueId: number, dependsOn: number): void
  isBlocked(issueId: number): boolean
  getReadyIssues(): number[]
  unblock(issueId: number): number[]  // Returns unblocked issue IDs
  detectCycles(): number[][]
}

interface GraphNode {
  issueId: number;
  dependsOn: number[];  // Issues this depends on
  blocks: number[];     // Issues this blocks
  state: IssueState;
}
```

**Files to Create:**
- `packages/core/src/dependency-graph.ts`
- `tests/dependency-graph.test.ts`

**Integration Points:**
- Modify `IssueQueue.addIssue()` to parse dependencies
- Modify `IssueQueue.getNext()` to check `isBlocked()`
- Modify `Orchestrator.processIssue()` to call `unblock()` on completion

---

### 5. GitHub Issues Sync [PRIORITY: 5] 🟠

**Effort:** S (3-4 hours)
**Impact:** Enables fully autonomous operation

**Problem:**
- Must manually create queue entries
- Can't automatically pick up new GitHub issues
- No PR creation/linking

**Requirements:**
- Sync issues from GitHub with label filter (e.g., `ai:ready`)
- Auto-create queue entries from issue metadata
- Parse priority from labels (e.g., `priority:high`)
- Link queue entries to GitHub issue URLs
- Update GitHub issue with status comments

**Acceptance Criteria:**
- [ ] `adls sync` fetches issues with `ai:ready` label
- [ ] Queue entries auto-created from GitHub issues
- [ ] Priority parsed from `priority:X` labels (default 50)
- [ ] GitHub issue updated with "🤖 Agent processing..." comment
- [ ] Tests mock `gh issue list` API

**Implementation Guide:**
```typescript
// apps/agent-loop/src/github-sync.ts
export class GitHubSync {
  async fetchIssues(labels: string[]): Promise<GitHubIssue[]>
  async createQueueEntries(issues: GitHubIssue[]): Promise<void>
  async updateIssueStatus(issueId: number, status: string): Promise<void>
}

interface GitHubIssue {
  number: number;
  title: string;
  body: string;
  labels: string[];
  url: string;
}

// CLI command
async function syncCommand() {
  const sync = new GitHubSync();
  const issues = await sync.fetchIssues(["ai:ready"]);
  await sync.createQueueEntries(issues);
  console.log(`Synced ${issues.length} issues to queue`);
}
```

**Files to Create:**
- `apps/agent-loop/src/github-sync.ts`
- `tests/github-sync.test.ts`

**Dependencies:** `gh` CLI

---

### 6. Auto-PR Creation [PRIORITY: 6] 🟠

**Effort:** S (3-4 hours)
**Impact:** Completes full autonomous workflow

**Problem:**
- Integrate stage is currently a stub
- Must manually create PRs
- No automated merging

**Requirements:**
- Create feature branch for each issue
- Commit generated files with proper message
- Create PR with `gh pr create`
- Link PR to original issue
- Optional: Auto-merge if quality gates pass

**Acceptance Criteria:**
- [ ] Feature branch created (`feature/issue-{id}`)
- [ ] Files committed with metadata
- [ ] PR created with title and body
- [ ] PR body includes acceptance criteria checklist
- [ ] `Closes #123` link in PR body
- [ ] Auto-merge if all validators passed (optional flag)
- [ ] Tests mock git/gh commands

**Implementation Guide:**
```typescript
// apps/agent-loop/src/pr-creator.ts
export class PRCreator {
  async createBranch(issueId: number): Promise<string>
  async commitFiles(branch: string, files: string[], message: string): Promise<void>
  async createPR(issueId: number, title: string, body: string): Promise<string>
  async mergePR(prNumber: number): Promise<void>
}

// Modify Orchestrator.handleIntegrate()
private async handleIntegrate(issue: Issue): Promise<StageResult> {
  const prCreator = new PRCreator();

  // Create branch
  const branch = await prCreator.createBranch(issue.id);

  // Commit files
  await prCreator.commitFiles(
    branch,
    issue.metadata.files || [],
    this.buildCommitMessage(issue)
  );

  // Create PR
  const prUrl = await prCreator.createPR(
    issue.id,
    issue.metadata.prTitle || issue.title,
    issue.metadata.prBody || ""
  );

  // Auto-merge if quality gates pass
  if (this.shouldAutoMerge(issue)) {
    await prCreator.mergePR(prNumber);
  }

  return { success: true, nextState: "done", metadata: { prUrl } };
}
```

**Files to Create:**
- `apps/agent-loop/src/pr-creator.ts`
- `tests/pr-creator.test.ts`

**Files to Modify:**
- `apps/agent-loop/src/orchestrator.ts` (handleIntegrate)

---

### 7. Concurrency Enforcement [PRIORITY: 7] 🟠

**Effort:** S (3-4 hours)
**Impact:** 3x throughput improvement

**Problem:**
- All issues processed serially
- `maxConcurrent` config ignored
- Can't utilize full system resources

**Requirements:**
- Worker pool pattern for parallel issue processing
- Respect `maxConcurrent` limit (default 3)
- Queue locking for concurrent safety
- Graceful handling of worker failures

**Acceptance Criteria:**
- [ ] 3 issues process in parallel (not serial)
- [ ] Queue state synchronized across workers
- [ ] Worker failure doesn't block other workers
- [ ] `adls stats` shows active worker count
- [ ] Tests validate concurrent execution

**Implementation Guide:**
```typescript
// apps/agent-loop/src/worker-pool.ts
export class WorkerPool {
  private workers: Worker[] = [];
  private maxWorkers: number;

  constructor(maxWorkers: number = 3) {
    this.maxWorkers = maxWorkers;
  }

  async start(orchestrator: Orchestrator): Promise<void> {
    for (let i = 0; i < this.maxWorkers; i++) {
      this.workers.push(new Worker(orchestrator, i));
    }

    await Promise.all(this.workers.map(w => w.run()));
  }

  stop(): void {
    this.workers.forEach(w => w.stop());
  }
}

class Worker {
  constructor(private orchestrator: Orchestrator, private id: number) {}

  async run(): Promise<void> {
    while (this.running) {
      const issue = this.orchestrator.getQueue().getNext();
      if (issue) {
        await this.orchestrator.processIssue(issue);
      } else {
        await this.sleep(5000);
      }
    }
  }
}
```

**Files to Create:**
- `apps/agent-loop/src/worker-pool.ts`
- `tests/worker-pool.test.ts`

**Files to Modify:**
- `apps/agent-loop/src/orchestrator.ts` (use WorkerPool)

---

### 8. Plugin Health Checks [PRIORITY: 8] 🟠

**Effort:** S (2-3 hours)
**Impact:** Improves reliability and debuggability

**Problem:**
- Plugins fail fast with no recovery
- No circuit breakers for flaky APIs
- Can't detect degraded performance

**Requirements:**
- Health check before plugin execution
- Circuit breaker pattern for API failures
- Timeout enforcement per plugin
- Graceful degradation (e.g., skip optional plugins)

**Acceptance Criteria:**
- [ ] Plugins report health status (healthy/degraded/down)
- [ ] Circuit breaker opens after 3 consecutive failures
- [ ] Circuit breaker closes after health check passes
- [ ] Timeouts enforced (abort execution after timeout)
- [ ] `adls health` shows plugin status
- [ ] Tests validate circuit breaker behavior

**Implementation Guide:**
```typescript
// packages/core/src/plugin-health.ts
export class PluginHealthChecker {
  private circuitBreakers: Map<string, CircuitBreaker> = new Map();

  async checkHealth(plugin: ToolPlugin): Promise<HealthStatus>
  isHealthy(pluginName: string): boolean
  recordFailure(pluginName: string): void
  recordSuccess(pluginName: string): void
}

class CircuitBreaker {
  private state: "closed" | "open" | "half-open" = "closed";
  private failureCount: number = 0;
  private lastFailureTime?: Date;

  shouldAllowRequest(): boolean
  recordSuccess(): void
  recordFailure(): void
}

enum HealthStatus {
  Healthy = "healthy",
  Degraded = "degraded",
  Down = "down"
}
```

**Files to Create:**
- `packages/core/src/plugin-health.ts`
- `tests/plugin-health.test.ts`

**Files to Modify:**
- `apps/agent-loop/src/orchestrator.ts` (check health before plugin.execute)

---

## MEDIUM PRIORITY (Quality & UX Improvements) 🟡

### 9. FeedbackLoop / Pattern Learning [PRIORITY: 9] 🟡

**Effort:** L (8-10 hours)
**Impact:** Improves success rate over time

**Problem:**
- Repeated mistakes not learned
- No pattern extraction from successful attempts
- Can't suggest approaches based on history

**Requirements:**
- Mine successful attempts for patterns
- Extract common error patterns
- Build knowledge base of approaches
- Suggest strategies based on issue similarity

**Acceptance Criteria:**
- [ ] Successful issues stored in pattern DB
- [ ] Failed issues analyzed for common errors
- [ ] Planner receives similar issue patterns
- [ ] `adls patterns` shows learned patterns
- [ ] Tests validate pattern matching

**Implementation Guide:**
```typescript
// packages/core/src/feedback-loop.ts
export class FeedbackLoop {
  private patterns: Map<string, Pattern> = new Map();

  async learnFromSuccess(issue: Issue): Promise<void>
  async learnFromFailure(issue: Issue): Promise<void>
  findSimilarIssues(issue: Issue): Pattern[]
  suggestApproach(issue: Issue): Approach[]
}

interface Pattern {
  id: string;
  issueType: string;  // generator/renderer/validator
  successRate: number;
  avgDuration: number;
  commonSteps: string[];
  commonErrors: string[];
  approaches: Approach[];
}

interface Approach {
  description: string;
  confidence: number;
  exampleIssueIds: number[];
}
```

**Files to Create:**
- `packages/core/src/feedback-loop.ts`
- `packages/core/src/pattern-matcher.ts`
- `tests/feedback-loop.test.ts`

---

### 10. CLI Interface [PRIORITY: 10] 🟡

**Effort:** S (3-4 hours)
**Impact:** Better developer experience

**Requirements:**
- `adls queue add <title> <body>` - Add issue manually
- `adls queue list [--state=ready]` - List issues
- `adls queue status <issue-id>` - Show issue details
- `adls queue retry <issue-id>` - Force retry
- `adls queue remove <issue-id>` - Remove issue
- `adls stats [--costs]` - Show statistics
- `adls sync` - Sync from GitHub
- `adls rollback <issue-id>` - Manual rollback
- `adls health` - Plugin health status

**Implementation Guide:**
```typescript
// apps/agent-loop/src/cli.ts
import { Command } from "commander";

const program = new Command();

program
  .command("queue add <title> [body]")
  .description("Add issue to queue")
  .option("-p, --priority <number>", "Priority (0-100)", "50")
  .action(async (title, body, options) => {
    const orchestrator = new Orchestrator();
    const queue = orchestrator.getQueue();
    const issue = queue.addIssue({
      id: Date.now(),
      title,
      body: body || "",
      state: "ready",
      priority: parseInt(options.priority),
      labels: []
    });
    console.log(`Added issue #${issue.id}`);
  });

program
  .command("queue list")
  .option("-s, --state <state>", "Filter by state")
  .action(async (options) => {
    const orchestrator = new Orchestrator();
    const queue = orchestrator.getQueue();
    const issues = options.state
      ? queue.getAllByState(options.state)
      : queue.getAllIssues();

    console.table(issues.map(i => ({
      id: i.id,
      title: i.title,
      state: i.state,
      priority: i.priority,
      attempts: `${i.metadata.attempts}/${i.metadata.maxAttempts}`
    })));
  });

program.parse();
```

**Files to Create:**
- `apps/agent-loop/src/cli.ts`

**Dependencies:** `commander` npm package

---

### 11. WebSocket API for Real-Time Updates [PRIORITY: 11] 🟡

**Effort:** M (5-6 hours)
**Impact:** Live monitoring and dashboards

**Requirements:**
- WebSocket server for real-time events
- Broadcast queue state changes
- Broadcast stage transitions
- Broadcast plugin progress
- Client library for dashboards

**Implementation Guide:**
```typescript
// apps/agent-loop/src/websocket-server.ts
import { WebSocketServer } from "ws";

export class ADLSWebSocketServer {
  private wss: WebSocketServer;

  constructor(port: number = 8080) {
    this.wss = new WebSocketServer({ port });
  }

  broadcast(event: WSEvent): void {
    this.wss.clients.forEach(client => {
      client.send(JSON.stringify(event));
    });
  }

  onIssueStateChange(issue: Issue): void {
    this.broadcast({
      type: "issue_state_change",
      issueId: issue.id,
      oldState: issue.state,
      newState: issue.state,
      timestamp: new Date().toISOString()
    });
  }
}

interface WSEvent {
  type: "issue_state_change" | "plugin_start" | "plugin_complete" | "queue_stats";
  timestamp: string;
  data: any;
}
```

**Files to Create:**
- `apps/agent-loop/src/websocket-server.ts`
- `apps/agent-loop/src/websocket-client.ts`

**Dependencies:** `ws` npm package

---

### 12. Monitoring & Metrics (Prometheus) [PRIORITY: 12] 🟡

**Effort:** S (3-4 hours)
**Impact:** Production observability

**Requirements:**
- Prometheus metrics endpoint
- Counter: issues_processed_total
- Gauge: issues_in_state{state}
- Histogram: stage_duration_seconds{stage}
- Counter: plugin_errors_total{plugin}
- Gauge: cost_usd_total

**Implementation Guide:**
```typescript
// apps/agent-loop/src/metrics.ts
import { Registry, Counter, Gauge, Histogram } from "prom-client";

export class MetricsCollector {
  private registry = new Registry();

  private issuesProcessed = new Counter({
    name: "adls_issues_processed_total",
    help: "Total issues processed by state",
    labelNames: ["state", "result"],
    registers: [this.registry]
  });

  private stageDuration = new Histogram({
    name: "adls_stage_duration_seconds",
    help: "Stage execution duration",
    labelNames: ["stage"],
    buckets: [1, 5, 10, 30, 60, 120, 300, 600],
    registers: [this.registry]
  });

  recordIssueProcessed(state: IssueState, success: boolean): void {
    this.issuesProcessed.inc({
      state,
      result: success ? "success" : "failure"
    });
  }

  recordStageDuration(stage: IssueState, durationMs: number): void {
    this.stageDuration.observe({ stage }, durationMs / 1000);
  }

  getMetrics(): string {
    return this.registry.metrics();
  }
}

// HTTP endpoint
app.get("/metrics", (req, res) => {
  res.set("Content-Type", this.registry.contentType);
  res.end(metrics.getMetrics());
});
```

**Files to Create:**
- `apps/agent-loop/src/metrics.ts`
- `apps/agent-loop/src/http-server.ts`

**Dependencies:** `prom-client` npm package

---

### 13. Autonomy Policy Enforcement [PRIORITY: 13] 🟡

**Effort:** S (2-3 hours)
**Impact:** Safety guardrails for production

**Requirements:**
- Enforce `requireHumanApproval` for sensitive files
- Check `maxAutonomousChanges` limit
- Validate `autoMergeConditions` before merge
- Risk scoring based on file changes

**Implementation Guide:**
```typescript
// packages/core/src/autonomy-enforcer.ts
export class AutonomyEnforcer {
  constructor(private policy: AutonomyPolicy) {}

  requiresApproval(files: string[]): boolean {
    return files.some(file =>
      this.policy.requireHumanApproval.some(pattern =>
        minimatch(file, pattern)
      )
    );
  }

  canAutoMerge(issue: Issue): boolean {
    const coverage = issue.metadata.coverage || 0;
    const riskScore = this.calculateRiskScore(issue);
    const validatorsPass = this.allValidatorsPassed(issue);

    return (
      coverage >= this.policy.autoMergeConditions.minTestCoverage &&
      riskScore <= this.policy.autoMergeConditions.maxRiskScore &&
      validatorsPass
    );
  }

  calculateRiskScore(issue: Issue): number {
    // Based on: file count, LOC changed, sensitive files touched
    let score = 0;
    const files = issue.metadata.files || [];

    score += Math.min(files.length / 10, 0.3);  // 30% max for file count
    score += this.requiresApproval(files) ? 0.5 : 0;  // 50% for sensitive files

    return score;
  }
}
```

**Files to Create:**
- `packages/core/src/autonomy-enforcer.ts`
- `tests/autonomy-enforcer.test.ts`

**Files to Modify:**
- `apps/agent-loop/src/orchestrator.ts` (check policy in handleIntegrate)

---

### 14. Audit Logging [PRIORITY: 14] 🟡

**Effort:** XS (2 hours)
**Impact:** Compliance and debugging

**Requirements:**
- Structured audit log for all state changes
- Log all plugin executions with input/output
- Tamper-proof log format
- Retention policy

**Implementation Guide:**
```typescript
// packages/core/src/audit-logger.ts
export class AuditLogger {
  private logPath: string = ".agent-loop/audit.jsonl";

  logStateChange(issue: Issue, oldState: IssueState, newState: IssueState, actor: string): void {
    this.append({
      timestamp: new Date().toISOString(),
      type: "state_change",
      issueId: issue.id,
      oldState,
      newState,
      actor,
      metadata: issue.metadata
    });
  }

  logPluginExecution(issueId: number, plugin: string, result: ToolResult): void {
    this.append({
      timestamp: new Date().toISOString(),
      type: "plugin_execution",
      issueId,
      plugin,
      success: result.success,
      duration: result.metrics?.duration,
      cost: result.metrics?.cost
    });
  }

  private append(entry: AuditEntry): void {
    // Append-only, no overwrites
    appendFileSync(this.logPath, JSON.stringify(entry) + "\n");
  }
}
```

**Files to Create:**
- `packages/core/src/audit-logger.ts`

---

### 15. Error Recovery & Retry Policies [PRIORITY: 15] 🟡

**Effort:** S (3 hours)
**Impact:** Improved reliability

**Requirements:**
- Retry transient API errors (rate limits, timeouts)
- Exponential backoff for retries
- Different retry policies per plugin
- Max retry budget per issue

**Implementation Guide:**
```typescript
// packages/core/src/retry-policy.ts
export class RetryPolicy {
  constructor(
    public maxRetries: number = 3,
    public initialDelayMs: number = 1000,
    public backoffMultiplier: number = 2,
    public maxDelayMs: number = 30000
  ) {}

  shouldRetry(error: Error, attempt: number): boolean {
    if (attempt >= this.maxRetries) return false;

    // Retry transient errors
    return this.isTransient(error);
  }

  getDelay(attempt: number): number {
    return Math.min(
      this.initialDelayMs * Math.pow(this.backoffMultiplier, attempt),
      this.maxDelayMs
    );
  }

  private isTransient(error: Error): boolean {
    const transientPatterns = [
      /rate limit/i,
      /timeout/i,
      /ECONNRESET/,
      /503/,
      /429/
    ];

    return transientPatterns.some(pattern => pattern.test(error.message));
  }
}
```

**Files to Create:**
- `packages/core/src/retry-policy.ts`

---

### 16. Plugin Versioning & Compatibility [PRIORITY: 16] 🟡

**Effort:** S (2-3 hours)
**Impact:** Prevents breaking changes

**Requirements:**
- Version plugins with semver
- Check compatibility before execution
- Migration scripts for breaking changes
- Deprecation warnings

**Implementation Guide:**
```typescript
// packages/core/src/plugin-registry.ts
export interface PluginMetadata {
  name: string;
  version: string;
  compatibleWith: string;  // Orchestrator version range
  deprecated?: boolean;
  replacedBy?: string;
}

export class PluginRegistry {
  private plugins: Map<string, VersionedPlugin> = new Map();

  register(plugin: ToolPlugin, metadata: PluginMetadata): void {
    if (!this.isCompatible(metadata)) {
      throw new Error(`Plugin ${metadata.name} requires orchestrator ${metadata.compatibleWith}`);
    }

    if (metadata.deprecated) {
      console.warn(`Plugin ${metadata.name} is deprecated. Use ${metadata.replacedBy} instead.`);
    }

    this.plugins.set(metadata.name, { plugin, metadata });
  }

  private isCompatible(metadata: PluginMetadata): boolean {
    const orchestratorVersion = "1.0.0";
    return satisfies(orchestratorVersion, metadata.compatibleWith);
  }
}
```

**Files to Create:**
- `packages/core/src/plugin-registry.ts`

---

## LOW PRIORITY (Nice to Have) 🟢

### 17. Web Dashboard [PRIORITY: 17] 🟢

**Effort:** L (10-12 hours)
**Impact:** Visual monitoring

**Requirements:**
- React dashboard showing queue state
- Real-time updates via WebSocket
- Issue detail views
- Stage progress visualization
- Cost tracking charts

**Tech Stack:** React + WebSocket client + Chart.js

---

### 18. Notification System [PRIORITY: 18] 🟢

**Effort:** S (2-3 hours)
**Impact:** Proactive alerts

**Requirements:**
- Slack notifications for escalations
- Email notifications for failures
- Discord webhook support
- Configurable notification rules

---

### 19. Plugin Marketplace [PRIORITY: 19] 🟢

**Effort:** L (12-15 hours)
**Impact:** Community ecosystem

**Requirements:**
- Registry of community plugins
- Plugin installation via CLI
- Plugin discovery and search
- Plugin ratings and reviews

---

### 20. Multi-Repository Support [PRIORITY: 20] 🟢

**Effort:** M (6-8 hours)
**Impact:** Scales to multiple projects

**Requirements:**
- Configure multiple repository paths
- Separate queues per repository
- Cross-repository dependencies
- Aggregate statistics

---

### 21. A/B Testing for Prompts [PRIORITY: 21] 🟢

**Effort:** M (5-6 hours)
**Impact:** Optimize prompt quality

**Requirements:**
- Define prompt variants
- Randomly assign variants to issues
- Track success rates per variant
- Statistical significance testing

---

### 22. Code Coverage Enforcement [PRIORITY: 22] 🟢

**Effort:** XS (1-2 hours)
**Impact:** Quality gate

**Requirements:**
- Run coverage reports in VERIFY stage
- Fail if coverage < threshold (default 80%)
- Track coverage trends over time
- Coverage reports in PR comments

---

### 23. Security Scanning [PRIORITY: 23] 🟢

**Effort:** S (2-3 hours)
**Impact:** Prevent vulnerabilities

**Requirements:**
- Run npm audit in VERIFY stage
- Scan for common vulnerabilities (injection, XSS)
- Check for exposed secrets
- Fail on high severity issues

---

### 24. Performance Benchmarking [PRIORITY: 24] 🟢

**Effort:** S (3-4 hours)
**Impact:** Prevent performance regressions

**Requirements:**
- Run performance tests in VERIFY stage
- Compare against baseline
- Fail if regression > threshold (e.g., 20% slower)
- Track performance trends

---

## Implementation Roadmap

### Week 1: Critical Safety (15h)
- Day 1-2: RollbackManager (8h)
- Day 3: Cost Tracking (3h)
- Day 3-4: File Locking (2h)
- Day 4-5: Testing & Integration (2h)

### Week 2: Production Features (16h)
- Day 1-2: DependencyGraph (6h)
- Day 3: GitHub Sync (4h)
- Day 4: Auto-PR Creation (4h)
- Day 5: Testing & Documentation (2h)

### Week 3: Quality & Reliability (14h)
- Day 1: Concurrency (4h)
- Day 2: Plugin Health Checks (3h)
- Day 3: CLI Interface (4h)
- Day 4-5: FeedbackLoop (initial) (3h)

### Week 4: Observability (10h)
- Day 1: WebSocket API (6h)
- Day 2: Prometheus Metrics (4h)

### Week 5+: Nice-to-Have Features
- Autonomy Policy enforcement
- Audit logging
- Dashboard
- Notifications
- etc.

---

## Quick Wins (Can be done today)

1. **File Locking** (1-2h) - Prevents data corruption
2. **Cost Tracking** (2-3h) - Prevents budget overruns
3. **CLI Interface** (3-4h) - Improves developer experience
4. **Audit Logging** (2h) - Enables debugging

**Total: ~8-11 hours for immediate safety improvements**

---

## Success Metrics

**After implementing Critical + High Priority items:**
- ✅ Zero data loss (RollbackManager)
- ✅ Cost visibility and limits (CostTracker)
- ✅ Parallel processing (3x throughput)
- ✅ Fully autonomous (GitHub sync + auto-PR)
- ✅ Safe concurrent access (file locking)

**Target Timeline:** 3-4 weeks for production-ready system

---

## Notes

- All effort estimates assume 1 experienced developer
- Includes time for testing, documentation, and integration
- Priority scores consider: safety, impact, complexity, dependencies
- Items 1-8 are recommended for production deployment
- Items 9-16 improve quality and UX
- Items 17-24 are optional enhancements

**Next Steps:**
1. Review and approve priorities
2. Start with Week 1 roadmap (Critical Safety)
3. Re-assess after each week based on learnings
