# DEV_PLAN.md

Comprehensive implementation guide for the Autonomous Development Loop System (ADLS).

**📋 Looking for daily workflow?** → Quick-reference commands and workflows are bundled in this document.

## References
- **DEV_PLAN_CODEX_VALIDATION.md** - ✅ **Codex CLI validation results & integration guide** (models, commands, patterns)
- **doc.md** - Full system architecture (queue, dependency graph, rollback, feedback loop, all 7 lifecycle stages)
- **doc2.md** - Runnable vertical slice (VERIFY/REVIEW validation plugins, Bun monorepo structure)
- **CLAUDE.md** - Project overview and context for Claude Code instances

---

## Project Goal

Build an autonomous agent system that processes GitHub issues from creation through code merge with minimal human oversight.

**Core capability:** Agents autonomously plan, implement, test, validate, and integrate code changes based on GitHub issue requirements.

---

## Tool Stack

### **Agent & AI**
- **Claude Code** - Primary development CLI (this tool)
- **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk`) - Reuses Claude Code credentials for programmatic access
- **Codex CLI** (`codex` CLI) - Secondary agent for cross-validation, delegated code/test generation, and multi-agent workflows
- **chrome-devtools-mcp@latest** - MCP server for agent-based validation and test development

### **Testing & Validation**
- **Playwright** - Frontend test development and browser automation
- **Bun** - Runtime, test runner, package manager

### **Integration**
- **GitHub CLI (`gh`)** - Issue management, PR creation, comments
- **Git** - Version control, branching, rollback points
- **MCP (Model Context Protocol)** - Claude Code ↔ DevTools integration

### **Database & Storage**
- **SQLite** - Attempt history, pattern learning, rollback snapshots

### **Cross-Agent Validation & Delegation**

**✅ Validated:** Codex CLI v0.42.0 installed, authenticated, and tested. See **DEV_PLAN_CODEX_VALIDATION.md** for:
- Available models: `gpt-5-codex` (default), `gpt-4.1`, `gpt-4.1-mini`, `o3`
- Validated commands and integration patterns
- Dual vision validation workflow
- TypeScript wrapper implementation
- Troubleshooting guide

**Integration Pattern:**
- Pair Claude-driven flows with Codex CLI sessions to cross-check plans, generate alternative implementations, and split subtasks.
- Use Claude for orchestrator context (dependency graph, policy) and delegate focused coding/test tasks to Codex when parallel progress or second opinions are needed.
- Invoke Codex non-interactively with `codex exec --model <model> --skip-git-repo-check "<prompt>"` and point `telemetry.rollout_recorder.path` at a writable workspace directory.
- Routes align with `doc.md` multi-model validator (lines 1773-1890) and `doc2.md` dual vision validator (lines 329-425).

### **Environment Bootstrap & Daily Commands**
```bash
# Install workspace dependencies
bun install
npx playwright install --with-deps

# Start DevTools MCP bridge when you need agent-driven inspections
npx chrome-devtools-mcp@latest --port 3939

# Export credentials
export ANTHROPIC_API_KEY=sk-ant-...
export CLAUDE_VISION_MODEL=claude-3-5-sonnet-latest   # optional override
export CODEX_API_KEY=sk-codex-...
mkdir -p .codex-rollouts

# Common Bun commands
bun run --filter apps/agent-loop dev      # watch mode
bun run --filter apps/agent-loop start    # run VERIFY→REVIEW loop
bun run --filter . build                  # build all packages
bun test                                  # run test suites
```

### **Claude ↔ Codex Collaboration Loop**
1. Use Claude Code for orchestrator reasoning, policy enforcement, and dependency context.
2. Spin up Codex CLI tasks for rapid snippet generation or validation; share context via git-tracked scratch files.
3. Compare outputs—Codex proposals feed back into Claude for final review before committing.
4. Archive cross-agent transcripts that influence implementation so the FeedbackLoop can learn delegate effectiveness.

---

## Development Workflow

### **Phase 1: Core Infrastructure (Current)**

#### 1.0 Prerequisites Checklist

**Before starting, ensure you have:**
- [ ] Bun installed (`brew install oven-sh/bun/bun`)
- [ ] Codex CLI installed (`brew install codex`)
- [ ] Playwright installed (`npx playwright install --with-deps`)
- [ ] GitHub CLI installed and authenticated (`brew install gh && gh auth login`)
- [ ] Git repository initialized with remote
- [ ] API keys ready:
  - [ ] `ANTHROPIC_API_KEY` (Claude SDK - Max plan)
  - [ ] `CODEX_API_KEY` (from Codex dashboard)

**Initial setup:**
```bash
# 1. Authenticate Codex CLI (stores credentials in ~/.codex/config.toml)
codex login

# 2. Verify authentication
codex --version  # Should show: codex-cli 0.42.0
cat ~/.codex/config.toml | grep model  # Should show: model = "gpt-5-codex"

# 3. Set up GitHub CLI for escalation comments
gh auth login
gh auth status
# gh repo set-default <owner/repo>  # Run after repo exists

# 4. Export environment variables (add to ~/.zshrc or ~/.bashrc)
export ANTHROPIC_API_KEY=sk-ant-...
export CODEX_API_KEY=sk-codex-...
export CLAUDE_VISION_MODEL=claude-3-5-sonnet-latest  # Optional

# 5. Create workspace directories
mkdir -p .codex-rollouts notes/codex examples/wordsearch
```

**Time estimate:** 15-20 minutes (one-time setup)

#### 1.1 Monorepo Setup
```bash
# Structure from doc2.md (lines 22-55)
cc_codex_bun/
├─ apps/
│  └─ agent-loop/          # Main orchestrator
│     ├─ src/
│     │  ├─ main.ts
│     │  └─ setup/plugin-registry.ts
│     ├─ package.json
│     └─ tsconfig.json
├─ packages/
│  ├─ core/                # Types, policy, state machine
│  │  ├─ src/types.ts
│  │  ├─ src/policy.ts
│  │  └─ package.json
│  ├─ plugins/             # Validator/implementer plugins
│  │  ├─ src/visual-validation.ts
│  │  ├─ src/devtools-inspector.ts
│  │  ├─ src/escalation-gate.ts
│  │  └─ package.json
│  ├─ render/              # Playwright helpers
│  │  ├─ src/screenshot.ts
│  │  ├─ src/cli.ts        # CLI wrapper for testing
│  │  └─ package.json
│  └─ ai/                  # Claude SDK + Codex CLI wrappers
│     ├─ src/claude.ts
│     ├─ src/codex.ts
│     └─ package.json
├─ .claude/
│  └─ mcp.json             # MCP server config
├─ .codex-rollouts/        # Codex telemetry output
├─ notes/codex/            # Captured delegation transcripts
├─ examples/wordsearch/    # Test fixtures
└─ package.json            # Bun workspace root
```

**Time estimate:** 30-45 minutes (includes creating all package.json files)

**Commands:**
```bash
# Initialize workspace
bun install
npx playwright install --with-deps

# Start MCP DevTools server (separate terminal)
npx chrome-devtools-mcp@latest --port 3939

# Development mode (watch)
bun run dev

# Run agent loop
bun run start

# Tests
bun test

# CLI tools for validation
bun run render examples/wordsearch/page.html  # Test Playwright
bun run validate examples/wordsearch/page.html  # Run validators
```

**Daily tasks:**
1. Implement or update `VisualValidationPlugin` (see lines 153-159 below) and verify Claude vision checks on current puzzle fixtures.
2. Extend `DevToolsInspectorPlugin` coverage with Playwright selectors (`doc2.md` lines 404-469) to enforce safe-area margins and capture console errors.
3. Keep `EscalationGatePlugin` wired to `gh issue comment` for automatic escalation when validators disagree or retries exhaust.
4. Capture Codex CLI transcripts under `notes/codex/` whenever delegation influenced implementation; they feed the future FeedbackLoop.

#### 1.2 Core Types (packages/core/src/types.ts)
From doc.md and doc2.md:
- `IssueState` - 7-state lifecycle
- `IssueNode` - Issue + dependencies + attempts
- `ToolPlugin` - Plugin interface (validator/implementer/analyzer/tester)
- `ToolContext` - Execution context for plugins
- `ToolResult` - Plugin execution results
- `ValidationResult`, `Finding` - Validation outputs

#### 1.3 Autonomy Policy (packages/core/src/policy.ts)
```typescript
export interface AutonomyPolicy {
  maxAutonomousChanges: number;
  requireHumanApproval: string[];  // File patterns
  autoMergeConditions: {
    minTestCoverage: number;
    maxRiskScore: number;
    requiredValidators: string[];
  };
  escalation: {
    attemptLimit: number;
    conflictDisagreement: number;  // 0.5 = 50% disagreement threshold
  };
}
```

---

### **Phase 2: Plugin System**

#### 2.1 Plugin Registry (apps/agent-loop/src/setup/plugin-registry.ts)
```typescript
import type { ToolPlugin } from '@adls/core/src/types';

export function setupPlugins(): ToolPlugin[] {
  return [
    new DevToolsInspectorPlugin(),
    new VisualValidationPlugin(),
    new EscalationGatePlugin(),
    // Add more plugins here
  ];
}
```

#### 2.2 Validation Plugins (from doc2.md)

**VisualValidationPlugin** (packages/plugins/src/visual-validation.ts)
- Uses Claude SDK + Vision API
- Validates print-ready pages (KDP margins, clipping, overlaps)
- Applicable stages: `verify`, `review`

**DevToolsInspectorPlugin** (packages/plugins/src/devtools-inspector.ts)
- Uses Playwright for DOM inspection
- Validates safe-area margins, element presence, console errors
- Applicable stages: `verify`, `review`

**EscalationGatePlugin** (packages/plugins/src/escalation-gate.ts)
- Posts GitHub comments when agents get stuck
- Uses `gh` CLI
- Applicable stage: `review`

#### 2.3 Plugin Development Pattern
```typescript
export class MyPlugin implements ToolPlugin {
  name = "my-plugin";
  type: "validator" | "implementer" | "analyzer" | "tester" = "validator";

  estimateDuration() { return 5000; }  // ms

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "verify" || ctx.stage === "implement";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    // Plugin logic here
    return {
      success: true,
      validation: { /* ... */ },
      artifacts: { /* ... */ },
      metrics: { duration: Date.now() - start }
    };
  }
}
```

---

### **Phase 3: Orchestration Components (from doc.md)**

#### 3.1 IssueQueue
Priority-based queue with concurrency control:
```typescript
class IssueQueue {
  async add(issueId: number, priority: number): Promise<void>;
  async getNext(): Promise<IssueNode | null>;
  getStatus(): { queued: number; processing: number; completed: number };
}
```

#### 3.2 DependencyGraph
```typescript
class DependencyGraph {
  addIssue(issue: IssueNode): void;
  getExecutableIssues(): IssueNode[];  // Issues with all dependencies met
  updateIssueState(issueId: number, state: IssueState): void;
  getDownstream(issueId: number): IssueNode[];  // Dependent issues
}
```

**Dependency types:**
- `blocks` - Blocker must complete first
- `depends-on` - Soft dependency
- `relates-to` - Related but not blocking
- `parent-of` - Parent/child relationship

#### 3.3 State Machine (7 states)
```
READY → PLAN → IMPLEMENT → VERIFY → REVIEW → INTEGRATE → DONE
  ↓       ↓        ↓          ↓         ↓          ↓
BLOCKED/FAILED (triggers rollback or escalation)
```

**State guards:**
- `canPlan`: Has acceptance criteria
- `canImplement`: Plan approved
- `canVerify`: Tests exist
- `canReview`: Tests passing
- `canIntegrate`: Review passed

#### 3.4 RollbackManager
```typescript
class RollbackManager {
  async createRollbackPoint(
    issueId: number,
    reason: string,
    validators: string[]
  ): Promise<RollbackPoint>;

  async rollback(pointId: string): Promise<boolean>;

  async autoRollbackOnFailure(
    issueId: number,
    failure: TestFailure
  ): Promise<void>;
}
```

**Rollback triggers:**
- Test failures >10%
- Coverage drops >5%
- Critical severity failures

#### 3.5 FeedbackLoop
```typescript
class FeedbackLoop {
  async recordAttempt(attempt: AttemptHistory): Promise<void>;
  async getSimilarSuccesses(context: string): Promise<Pattern[]>;
  async getFailurePatterns(errorPattern: string): Promise<Pattern[]>;
  async suggestApproach(
    issue: IssueNode,
    previousAttempts: AttemptHistory[]
  ): Promise<ApproachSuggestion>;
}
```

Learns from:
- Successful attempts → reusable patterns
- Failed attempts → patterns to avoid
- Tool effectiveness per context

#### 3.6 OrchestrationEngine (apps/agent-loop/src/orchestrator.ts)
Main loop that coordinates everything:
```typescript
class OrchestrationEngine {
  private dependencyGraph: DependencyGraph;
  private rollbackManager: RollbackManager;
  private feedbackLoop: FeedbackLoop;
  private pluginManager: PluginManager;

  async processIssue(issueId: number): Promise<void> {
    // 1. Check dependencies
    // 2. Get approach suggestion from feedback loop
    // 3. Create rollback point
    // 4. Execute through state machine
    // 5. Record attempt for learning
    // 6. Handle success/failure
    // 7. Process unblocked issues
  }
}
```

---

## Claude Agent SDK Integration

```typescript
// packages/ai/src/claude.ts
let claudeClientPromise: Promise<any> | null = null;

async function getClaudeClient(): Promise<any> {
  if (!claudeClientPromise) {
    claudeClientPromise = (async () => {
      const sdk: any = await import("@anthropic-ai/claude-agent-sdk");
      if (typeof sdk.createClaudeClient === "function") return sdk.createClaudeClient();
      if (sdk.ClaudeCode?.create) return sdk.ClaudeCode.create();
      if (typeof sdk.default === "function") return sdk.default();
      throw new Error("Claude Agent SDK client factory not found");
    })();
  }
  return claudeClientPromise;
}

// Vision analysis for visual validation
export async function claudeVisionAnalyzePng(
  pngBase64: string,
  prompt: string
) {
  const client = await getClaudeClient();
  return client.messages.create({
    model: process.env.CLAUDE_VISION_MODEL ?? "claude-3-5-sonnet-latest",
    max_tokens: 800,
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/png", data: pngBase64 } },
        { type: "text", text: prompt }
      ]
    }]
  });
}

// Code generation for IMPLEMENT stage
export async function claudeCodeGen(prompt: string) {
  const client = await getClaudeClient();
  return client.messages.create({
    model: "claude-3-5-sonnet-latest",
    max_tokens: 4096,
    messages: [{ role: "user", content: prompt }]
  });
}
```

### Environment Variables
```bash
export ANTHROPIC_API_KEY=sk-ant-...
export CLAUDE_VISION_MODEL=claude-3-5-sonnet-latest  # Optional override
```

---

## Playwright Integration

### Setup (packages/render/src/screenshot.ts)
```typescript
import { chromium } from "playwright";

export async function renderFileToPng(
  inputPath: string,
  selector?: string
): Promise<Buffer> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    await page.goto(`file://${inputPath}`, { waitUntil: "networkidle" });

    // Capture console errors
    const errors: string[] = [];
    page.on("console", msg => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    // Screenshot element or full page
    let buf: Buffer;
    if (selector) {
      const el = await page.waitForSelector(selector, { state: "attached" });
      buf = await el.screenshot({ type: "png" });
    } else {
      buf = await page.screenshot({ fullPage: true, type: "png" });
    }

    return buf;
  } finally {
    await browser.close();
  }
}
```

### Frontend Test Development
```typescript
// packages/plugins/src/frontend-test-generator.ts
import { chromium, type Page } from "playwright";

export class FrontendTestGenerator implements ToolPlugin {
  name = "frontend-test-generator";
  type = "implementer";

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const browser = await chromium.launch();
    const page = await browser.newPage();

    // Navigate to app
    await page.goto(ctx.config.url as string);

    // Generate tests based on page structure
    const testCode = await this.generateTests(page);

    await browser.close();

    return {
      success: true,
      output: { testCode },
      metrics: { duration: Date.now() - start }
    };
  }

  private async generateTests(page: Page): Promise<string> {
    // Use Claude SDK to generate test code based on DOM structure
    const html = await page.content();
    // ... generate tests via Claude SDK
  }
}
```

---

## MCP DevTools Integration

### Configuration (.claude/mcp.json)
```json
{
  "servers": {
    "devtools": {
      "command": "npx",
      "args": ["chrome-devtools-mcp@latest", "--port", "3939"]
    }
  }
}
```

### Starting MCP Server
```bash
# In separate terminal
npx chrome-devtools-mcp@latest --port 3939
```

### Usage in Plugins
MCP DevTools provides:
- Browser inspection capabilities
- Network monitoring
- Console output capture
- Performance metrics
- DOM manipulation

**Integration with DevToolsInspectorPlugin:**
```typescript
// packages/plugins/src/devtools-inspector.ts
export class DevToolsInspectorPlugin implements ToolPlugin {
  async execute(ctx: ToolContext): Promise<ToolResult> {
    // Playwright handles browser automation
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    // MCP DevTools provides additional inspection via Claude Code
    // Available through Claude Code's MCP integration

    // Check DOM structure, margins, console errors
    const findings = await this.inspectPage(page, ctx.config);

    await browser.close();

    return {
      success: !findings.some(f => f.severity === "error"),
      validation: { /* ... */ },
      artifacts: { logs: errors }
    };
  }
}
```

---

## CLI Tooling

### GitHub CLI Integration
```typescript
// packages/plugins/src/escalation-gate.ts
import { spawn } from "node:child_process";

async function ghComment(issueId: number, body: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn("gh", [
      "issue", "comment",
      String(issueId),
      "--body", body
    ], { stdio: "inherit" });

    p.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error("gh failed"))
    );
  });
}
```

### Git Operations
```typescript
// packages/core/src/rollback.ts
import { exec } from "node:child_process";
import { promisify } from "node:util";

const execAsync = promisify(exec);

export class RollbackManager {
  async getCurrentCommit(): Promise<string> {
    const { stdout } = await execAsync("git rev-parse HEAD");
    return stdout.trim();
  }

  async getCurrentBranch(): Promise<string> {
    const { stdout } = await execAsync("git branch --show-current");
    return stdout.trim();
  }

  async rollback(commitHash: string): Promise<void> {
    await execAsync(`git checkout ${commitHash}`);
  }

  async createBranch(issueId: number): Promise<string> {
    const branchName = `adls/issue-${issueId}`;
    await execAsync(`git checkout -b ${branchName}`);
    return branchName;
  }
}
```

---

## Development Phases

### **Phase 1: Foundation** ✓ (Current Focus)
- [x] Monorepo structure (doc2.md)
- [x] Core types and interfaces
- [x] Autonomy policy
- [ ] VisualValidationPlugin implementation
- [ ] DevToolsInspectorPlugin implementation
- [ ] EscalationGatePlugin implementation
- [ ] Minimal agent-loop runner (VERIFY/REVIEW only)

### **Phase 2: Orchestration**
- [ ] IssueQueue implementation
- [ ] DependencyGraph implementation
- [ ] State machine (7 states)
- [ ] Plugin manager
- [ ] GitHub issue ingestion

### **Phase 3: Safety & Learning**
- [ ] RollbackManager
- [ ] FeedbackLoop pattern extraction
- [ ] Attempt history database (SQLite)
- [ ] Auto-rollback logic

### **Phase 4: Full Lifecycle**
- [ ] PLAN stage plugins
- [ ] IMPLEMENT stage plugins (code generation)
- [ ] Frontend test generation (Playwright + Claude SDK)
- [ ] INTEGRATE stage (PR creation, auto-merge)

### **Phase 5: Production**
- [ ] WebSocket API for real-time updates
- [ ] Audit logging
- [ ] Monitoring/metrics
- [ ] GitHub Actions CI/CD integration

---

## File Structure for Implementation

```
cc_codex_bun/
├─ apps/
│  └─ agent-loop/
│     ├─ src/
│     │  ├─ main.ts                    # Entry point
│     │  ├─ orchestrator.ts            # OrchestrationEngine
│     │  ├─ queue.ts                   # IssueQueue
│     │  ├─ dependency-graph.ts        # DependencyGraph
│     │  ├─ state-machine.ts           # State transitions
│     │  └─ setup/
│     │     └─ plugin-registry.ts      # Plugin setup
│     └─ package.json
│
├─ packages/
│  ├─ core/
│  │  ├─ src/
│  │  │  ├─ types.ts                   # Core interfaces
│  │  │  ├─ policy.ts                  # AutonomyPolicy
│  │  │  └─ rollback.ts                # RollbackManager
│  │  └─ package.json
│  │
│  ├─ plugins/
│  │  ├─ src/
│  │  │  ├─ visual-validation.ts       # Claude Vision validator
│  │  │  ├─ devtools-inspector.ts      # Playwright inspector
│  │  │  ├─ escalation-gate.ts         # GitHub comment poster
│  │  │  ├─ frontend-test-gen.ts       # Test generator
│  │  │  └─ code-implementer.ts        # Code generation
│  │  └─ package.json
│  │
│  ├─ render/
│  │  ├─ src/
│  │  │  └─ screenshot.ts              # Playwright helpers
│  │  └─ package.json
│  │
│  ├─ ai/
│  │  ├─ src/
│  │  │  └─ claude.ts                  # Claude SDK wrappers
│  │  └─ package.json
│  │
│  └─ feedback/
│     ├─ src/
│     │  ├─ learning.ts                # FeedbackLoop
│     │  └─ patterns.ts                # Pattern extraction
│     └─ package.json
│
├─ .claude/
│  └─ mcp.json                         # MCP server config
│
├─ .github/
│  ├─ ISSUE_TEMPLATE/
│  │  ├─ puzzle_generator.md
│  │  └─ renderer.md
│  └─ ai/
│     └─ escalation-comment.md
│
├─ docs/
│  ├─ KDP-Puzzle-Factory.md
│  └─ API.md
│
├─ package.json                        # Workspace root
├─ tsconfig.base.json
├─ CLAUDE.md                           # Project context
├─ DEV_PLAN.md                         # This file
├─ doc.md                              # Full architecture
└─ doc2.md                             # Vertical slice spec
```

---

## Next Steps

### Immediate (Phase 1 Completion)
1. Implement VisualValidationPlugin with Claude SDK
2. Implement DevToolsInspectorPlugin with Playwright
3. Implement EscalationGatePlugin with `gh` CLI
4. Create minimal agent-loop runner for VERIFY/REVIEW stages
5. Test with KDP puzzle page validation

### Commands to Run
```bash
# Setup
bun install
npx playwright install --with-deps

# Start MCP server (separate terminal)
npx chrome-devtools-mcp@latest --port 3939

# Set environment
export ANTHROPIC_API_KEY=sk-ant-...

# Run validation test
bun run --filter apps/agent-loop start

# Expected output:
# [VERIFY] devtools-inspector -> passed
# [VERIFY] visual-validation -> passed
# [REVIEW] visual-validation -> passed
# [REVIEW] escalation-gate -> passed (if needed)
```

### After Phase 1
- Implement IssueQueue and DependencyGraph
- Extend to PLAN and IMPLEMENT stages
- Add RollbackManager and FeedbackLoop
- Test with real GitHub issues

---

## Testing Strategy

### Unit Tests (60%)
```typescript
// packages/core/src/__tests__/dependency-graph.test.ts
describe('DependencyGraph', () => {
  test('getExecutableIssues returns only unblocked issues', () => {
    const graph = new DependencyGraph();
    graph.addIssue({ id: 1, dependencies: [{ issueId: 2, type: 'blocks' }] });
    graph.addIssue({ id: 2, dependencies: [] });

    const executable = graph.getExecutableIssues();
    expect(executable.map(i => i.id)).toEqual([2]);
  });
});
```

### Integration Tests (30%)
```typescript
// apps/agent-loop/src/__tests__/orchestrator.test.ts
describe('OrchestrationEngine', () => {
  test('processes issue through VERIFY/REVIEW stages', async () => {
    const engine = new OrchestrationEngine();
    await engine.processIssue(123);

    const issue = await loadIssue(123);
    expect(issue.state).toBe('review');
  });
});
```

### E2E Tests (10%)
```bash
# Test full workflow with real GitHub issue
bun test:e2e
```

---

## Reference Commands & Workflows

Use this section as your at-a-glance checklist while working through backlog items.

### Quick Command Reference
```bash
# Environment setup
bun install
npx playwright install --with-deps
npx chrome-devtools-mcp@latest --port 3939  # MCP server

# Development
bun run --filter apps/agent-loop dev     # Watch mode
bun run --filter apps/agent-loop start   # Run validators
bun test                                 # Run all tests

# Git + GitHub
git checkout -b adls/issue-123           # Feature branch
gh issue list --label "ai:ready"         # List ready issues
gh pr create                             # Create PR
```

### Git & GitHub Workflows
```bash
# Create a feature branch for an ai:ready issue
gh issue list --label "ai:ready"
git checkout -b adls/issue-123

# Run validators/tests before committing
bun test

# Commit and push
git add packages/plugins packages/ai packages/render
git commit -m "feat: implement VERIFY/REVIEW validation plugins"
git push -u origin adls/issue-123

# Open a pull request
gh pr create \
  --title "Implement VisualValidationPlugin" \
  --body "Closes #123. Implements Claude + Codex validation for KDP margins."

# Escalate when agents stall
gh issue comment 123 --body "Agent stuck: validator disagreement >50%. See .agent-loop/artifacts/"
```

### Codex CLI Usage Patterns
```bash
# Quick non-interactive run (requires CODEX_API_KEY and writable rollout directory)
mkdir -p .codex-rollouts
codex exec --model gpt-4.1-mini --skip-git-repo-check \
  "Write Playwright assertions for .puzzle-grid and .word-list" \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts"

# Stream structured events (use experimental schema)
codex exec --model gpt-4.1 --experimental-json \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Return structured VERIFY plan"

# Delegate via stdin (pipe context)
cat diff.patch | codex exec --model gpt-4.1 --skip-git-repo-check - \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts"
```
> **Troubleshooting:** If you encounter `failed to initialize rollout recorder (os error 1)`, run Codex outside restrictive seatbelt contexts or ensure the recorder path points to a writable directory, as shown above.

---

## Success Criteria

### Phase 1 (Validation Plugins)
- [ ] VisualValidationPlugin validates KDP margins correctly
- [ ] DevToolsInspectorPlugin detects safe-area violations
- [ ] EscalationGatePlugin posts GitHub comments
- [ ] Minimal runner processes VERIFY/REVIEW stages
- [ ] Tests pass with >80% coverage

### Phase 2 (Orchestration)
- [ ] IssueQueue processes issues by priority
- [ ] DependencyGraph unblocks issues correctly
- [ ] State machine transitions through all 7 states
- [ ] GitHub issues ingested and processed

### Phase 3 (Safety)
- [ ] RollbackManager auto-rolls back on test failures
- [ ] FeedbackLoop learns from successful attempts
- [ ] Attempt history stored in SQLite

### Phase 4 (Full Lifecycle)
- [ ] PLAN stage generates implementation plans
- [ ] IMPLEMENT stage writes code
- [ ] Frontend tests generated with Playwright
- [ ] PRs created and merged automatically

---

## Notes

- Use Claude Code for all development tasks
- Claude SDK for programmatic API access (vision, code gen)
- Playwright for browser automation and test development
- chrome-devtools-mcp for enhanced inspection capabilities
- Keep focus on practical implementation, not theoretical economics
- Build incrementally: validation plugins → orchestration → learning → full lifecycle
