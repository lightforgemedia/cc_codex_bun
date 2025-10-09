# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repository contains **two complementary documents** defining an Autonomous Development Loop System (ADLS):

### **doc.md (8,818 lines)** - Master Architecture Specification
Complete autonomous development system for processing GitHub issues end-to-end with minimal human oversight.

**Full lifecycle:** READY → PLAN → IMPLEMENT → VERIFY → REVIEW → INTEGRATE → DONE

**Core components:**
- IssueQueue with priority/concurrency control
- DependencyGraph with cycle detection
- OrchestrationEngine coordinating all stages
- RollbackManager with git snapshots and auto-rollback
- FeedbackLoop learning from attempt history
- MultiModelValidator for AI consensus

**Target:** 70% autonomous completion, <$0.50 per issue, sub-60s latency

### **doc2.md (821 lines)** - Vertical Slice Implementation
Runnable Bun/TypeScript monorepo implementing **VERIFY → REVIEW stages only** for visual/print artifacts.

**Concrete plugins:**
- VisualValidationPlugin (Claude Vision primary, optional second-opinion via Codex CLI-driven vision checks)
- DevToolsInspectorPlugin (Playwright DOM/console/margin validation)
- EscalationGatePlugin (GitHub comment posting)

**Primary use case:** KDP puzzle book factory (word search, sudoku, crosswords)

**Critical relationship (doc2.md:818):** *"If you want full end‑to‑end: add your GitHub queue/orchestrator (you already have one; this repo slots in)."*

**Cross-Agent Strategy:** Claude provides orchestration and long-context planning, while Codex delivers fast delegated code or Playwright spec generation. This mirrors the multi-model validator path in `doc.md` (MultiModelValidator, lines 1773–1890) and the dual-vision checks in `doc2.md` (lines 329–381).

## Repository Structure

**Documentation hierarchy:**
- `CLAUDE.md` - **This file** - Project context and overview (read this first)
- `IMPLEMENTATION_GUIDE.md` - ✅ **Step-by-step build guide** ← Start here to build Phase 1 (4-5 hours)
- `DEV_PLAN.md` - **Development plan + daily workflows** ← Reference for architecture details
- `DEV_PLAN_CODEX_VALIDATION.md` - ✅ **Codex CLI validated integration guide** (models, commands, patterns)
- `doc.md` - Complete architecture specification with TypeScript code (~72k tokens)
- `doc2.md` - Runnable vertical slice spec (VERIFY/REVIEW validation) (~23k tokens)
- `README.md` - Brief project identifier

**Note**: This repository currently contains primarily documentation and specifications rather than executable code. The docs describe a proposed monorepo structure with:
- `apps/agent-loop/` - Main agent orchestration
- `packages/core/` - Core types and policy
- `packages/plugins/` - Visual validation, DevTools inspection, escalation plugins
- `packages/render/` - Playwright-based screenshot/rendering
- `packages/ai/` - Claude SDK wrappers

## Tool Stack

### **Agent & AI**
- **Claude Code** - Primary development CLI (you are running this now)
- **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk`) - Uses Claude session credentials for programmatic access
- **Codex CLI** (`codex` CLI) - Secondary agent for delegated tasks, cross-agent validation, and rapid prototyping
- **chrome-devtools-mcp@latest** - MCP server for agent-based validation and test development

### **Testing & Validation**
- **Playwright** - Frontend test development and browser automation
- **Bun** - Runtime, test runner, package manager

### **Integration**
- **GitHub CLI (`gh`)** - Issue management, PR creation, comments
- **Git** - Version control, branching, rollback points
- **MCP (Model Context Protocol)** - Claude Code ↔ DevTools integration

## Common Commands

```bash
# Install dependencies
bun install
npx playwright install --with-deps

# Start MCP DevTools server (separate terminal)
npx chrome-devtools-mcp@latest --port 3939

# Set environment
export ANTHROPIC_API_KEY=sk-ant-...

# Development mode (watch)
bun run dev
# Or specifically:
bun run --filter apps/agent-loop dev

# Production start
bun run start
# Or:
bun run --filter apps/agent-loop start

# Build all packages
bun run --filter . build

# Run tests
bun test
```

## Codex CLI Quick Start

```bash
# Authenticate once
codex login

# Non-interactive execution
codex exec --model gpt-4.1-mini --skip-git-repo-check "Summarize VERIFY checklist" \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts"
```

> **Note:** In macOS seatbelt-restricted shells we observed `failed to initialize rollout recorder`. Point the recorder to a writable directory (as above) or run Codex outside the sandbox.

## Architecture Highlights

### Core Components
1. **Dependency Graph** - Manages issue dependencies with cycle detection
2. **Rollback Manager** - Automatic rollback on test failures or coverage drops
3. **Feedback Loop** - Learning system that improves from attempt history
4. **Plugin System** - Validator, implementer, analyzer, and tester plugins
5. **Validation Stack** - Claude SDK (vision + code), Playwright (DOM/visual), DevTools (inspection)

### Key Plugins (from spec)
- **VisualValidationPlugin** - Uses Claude Vision API to verify print-ready pages for KDP (margins, clipping, grid alignment)
- **DevToolsInspectorPlugin** - Playwright-based DOM/console/network validation, frontend test development
- **EscalationGatePlugin** - Posts GitHub comments when agents get stuck

### Issue States
`ready` → `plan` → `implement` → `verify` → `review` → `integrate` → `done`
(with `failed` and `blocked` as error states)

## Environment Variables

```bash
# Claude Agent SDK - uses ~/.claude.json automatically (no API key needed)
CLAUDE_VISION_MODEL=claude-3-5-sonnet-latest  # Optional: override default model

# Codex CLI - requires `codex login` first
CODEX_API_KEY=sk-codex-...                # Set by `codex login`

# Development/Testing
ISSUE_ID=123                              # For testing specific issue processing
```

**Authentication:**
- **Claude Agent SDK**: Uses stored token from `~/.claude.json` (created by Claude Code login)
  - No API key required
  - Max plan credentials work automatically
  - Run `claude setup-token` if token not already set up
- **Codex CLI**: Run `codex login` to store credentials in `~/.codex/config.toml`

## MCP (Model Context Protocol)

The spec includes MCP DevTools integration via `.claude/mcp.json`:
```bash
# Start MCP server (optional, for Claude Code integration)
npx @modelcontextprotocol/server-devtools@latest --port 3939
```

## Testing Strategy (from spec)

- **Unit tests**: 60% of test suite, 90% coverage target
- **Integration tests**: 30%, focusing on GitHub API and plugin interactions
- **E2E tests**: 10%, validating complete issue flow
- Uses property-based testing for generators (same seed = same puzzle)

## Autonomy & Safety

**Progressive Autonomy Model**:
- Max 100 autonomous changes before requiring approval
- Human approval required for: `.github/workflows/*`, `package.json`, `*.config.*`, `.env*`
- Auto-merge conditions: 80% test coverage, max 30% risk score, required validators pass
- Automatic escalation after 3 failed attempts or 50% model disagreement

**Rollback Triggers**:
- Test failures > 10%
- Coverage drops > 5%
- Critical severity failures

## Key Design Patterns

1. **Dependency-first**: Issues can declare `blocks`, `depends-on`, `relates-to`, `parent-of` relationships
2. **Validator composition**: Multiple validators (vision, devtools, security, codex) must agree
3. **Rollback points**: Git commits + artifact snapshots + confidence scores
4. **Pattern learning**: Successful/failed attempts are mined for reusable patterns
5. **Safe-area enforcement**: KDP requires ≥0.375in margins on 6x9in pages; plugins validate this

## Development Context

This is a **specification repository** — not a running application.

### **Current State**
- doc2.md provides **runnable code** for VERIFY/REVIEW validation stages
- doc.md provides **complete architecture** for full autonomous loop
- **Gap:** Queue, dependency graph, rollback, feedback loop, and PLAN/IMPLEMENT/INTEGRATE stages not yet implemented

### **To Build the Full System**

**Phase 1: Run the Vertical Slice (doc2.md)**
1. Create the monorepo structure described in doc2.md
2. Set up Bun workspaces with packages/core, packages/plugins, packages/render, packages/ai
3. Implement the three plugins: VisualValidation, DevToolsInspector, EscalationGate
4. Set up Playwright for rendering
5. Wire up Claude SDK integrations and configure Codex CLI access
6. Test with KDP puzzle page validation

**Phase 2: Add Missing Orchestration (doc.md)**
1. Implement IssueQueue (priority, concurrency, retry logic)
2. Implement DependencyGraph (blocks, depends-on, cycle detection)
3. Extend agent-loop to handle all 7 states (not just VERIFY/REVIEW)
4. Add PLAN stage plugins (planning, acceptance criteria generation)
5. Add IMPLEMENT stage plugins (code generation, TDD)
6. Add INTEGRATE stage plugins (PR creation, auto-merge)

**Phase 3: Add Safety & Learning (doc.md)**
1. Implement RollbackManager (git snapshots, auto-rollback on failure)
2. Implement FeedbackLoop (pattern extraction, approach suggestion)
3. Add cost tracking and limits
4. Add risk scoring
5. Implement multi-model cross-validation
6. Add quality gates (pre-commit, pre-merge, pre-release)

**Phase 4: Production Hardening**
1. Add WebSocket API for real-time updates
2. Implement CLI commands
3. Set up monitoring (Prometheus/Grafana)
4. Add audit logging
5. Implement progressive autonomy controls
6. Deploy with Docker + GitHub Actions CI/CD

## Related Use Cases

The architecture supports any deterministic generator + visual validation use case:
- Puzzle books (word search, sudoku, crosswords, cryptograms)
- Educational worksheets (math drills, handwriting practice)
- Print catalogs and line sheets
- Menu/price list PDFs
- Scientific report PDFs with figures

All benefit from: deterministic generation, visual correctness checks, safe-area validation, and autonomous agent loops.

---

## Development Focus

### **What ADLS Does**
Autonomous agent system that processes GitHub issues through a full development lifecycle:
1. **PLAN** - Generate implementation plan from issue requirements
2. **IMPLEMENT** - Write code, tests, documentation
3. **VERIFY** - Run tests, validate with Playwright
4. **REVIEW** - Visual validation (Claude Vision), DevTools inspection
5. **INTEGRATE** - Create PR, auto-merge if quality gates pass
6. **DONE** - Close issue, learn from attempt

### **Why This Approach**
- **Autonomous orchestration** - Multi-step workflows without human intervention
- **Self-validation** - Claude SDK validates code + visual output
- **Safe failure handling** - Auto-rollback on test failures or coverage drops
- **Learning from attempts** - Pattern extraction improves future attempts
- **Dependency-aware** - Unblocks issues as dependencies complete

### **Initial Use Case: KDP Puzzle Books**
Chosen because:
1. **Deterministic generators** - Same seed = same output (perfect for testing)
2. **Clear visual acceptance** - Print-ready validation is objective
3. **Low security risk** - Good for validating the system
4. **Modular decomposition** - Generator, renderer, validator are independent

### **Current Repository Status**
- **doc.md** = Complete architecture (all 7 lifecycle stages)
- **doc2.md** = Runnable code for VERIFY/REVIEW stages only
- **DEV_PLAN.md** = Practical implementation guide ← **Start here for development**
- **Implementation gap** = Queue, dependency graph, rollback, feedback loop, PLAN/IMPLEMENT/INTEGRATE stages

### **Development Phases**
1. **Phase 1** (Current) - Validation plugins (VERIFY/REVIEW)
2. **Phase 2** - Orchestration (Queue, DependencyGraph, State Machine)
3. **Phase 3** - Safety & Learning (RollbackManager, FeedbackLoop)
4. **Phase 4** - Full lifecycle (PLAN, IMPLEMENT, INTEGRATE stages)
