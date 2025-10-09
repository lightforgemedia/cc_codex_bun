# Source File Summary

Last updated: 2025-10-09

Running inventory of authored source files in the `cc_codex_bun` repo. Generated to make it easy to locate implementation hotspots and understand each file's intent at a glance.

## apps/agent-loop/src

| Path | Role | Highlights |
| --- | --- | --- |
| `apps/agent-loop/src/main.ts` | CLI entry point for the validation workflow | Orchestrates the VERIFY→REVIEW flow on a single HTML puzzle page, captures screenshots, runs vision + DOM validators, aggregates results, and writes artifacts to `.agent-loop/`. |
| `apps/agent-loop/src/orchestrator.ts` | Core state machine for the autonomous loop | Implements the queue-driven lifecycle (`ready → plan → implement → verify → review → integrate → done`), wires planner/codegen/validation plugins, manages retries, telemetry, and PR metadata. **Now includes RollbackManager integration** (lines 110-117, 418-425, 590-604, 723-734) for automatic rollback on test failures >10% or coverage drops >5%. |
| `apps/agent-loop/src/validate-code-project.ts` | CLI for code-project VERIFY/REVIEW | Runs TypeScript compile + Bun tests, then the escalation gate against a codebase directory, emitting combined reports and controlling exit codes for CI usage. |

## apps/agent-loop/tests

| Path | Role | Highlights |
| --- | --- | --- |
| `apps/agent-loop/tests/e2e.sh` | Smoke test harness | Shell wrapper that executes end-to-end validation scenarios against provided fixtures. |
| `apps/agent-loop/tests/e2e-tests.sh` | Batch E2E runner | Invokes multiple scenario checks (valid page, invalid margins, etc.) for regression screening. |
| `apps/agent-loop/tests/fixtures/*.html` | Test fixtures | HTML puzzle pages used by integration scripts to validate visual + DOM checks (valid layout, content cutoff, invalid margins). |

## packages/ai/src

| Path | Role | Highlights |
| --- | --- | --- |
| `packages/ai/src/claude.ts` | Claude Agent SDK wrapper | Provides text and vision helpers around `@anthropic-ai/claude-agent-sdk`, handles permission bypass mode, stderr parsing, and response extraction. |
| `packages/ai/src/codex.ts` | Codex CLI wrapper | Spawns `codex exec`, parses JSONL streaming events, enforces timeouts, and exposes text/vision helpers for model delegation. |
| `packages/ai/src/test-agent-sdk.ts` | Smoke test CLI | Ensures the Claude Agent SDK loads, has expected surface, and can perform a minimal API call. |
| `packages/ai/src/test-vision.ts` | Vision CLI probe | Converts a local PNG to Base64 and checks Claude vision responses for manual verification. |
| `packages/ai/src/test-vision-query.ts` | Vision query demo | Exercises the async-iterable query path against a known puzzle screenshot to validate end-to-end SDK behavior. |

## packages/core/src

| Path | Role | Highlights |
| --- | --- | --- |
| `packages/core/src/types.ts` | Shared type exports | Centralizes common interfaces (tool context/results, validation payloads, queue exports). |
| `packages/core/src/issue-queue.ts` | Persistent issue queue | Implements on-disk queue/state machine with transition validation, retry accounting, stats, and metadata tracking. |
| `packages/core/src/retry-logger.ts` | Structured retry logging | Writes JSONL events for retry attempts, transitions, max-attempt breaches, and success metrics. |
| `packages/core/src/policy.ts` | Default autonomy policy | Defines guardrails for autonomous changes, merge gates, and escalation thresholds. |
| `packages/core/src/rollback-manager.ts` | **Safe state recovery system** | **[NEW - Phase 3]** Creates git checkpoints before stage transitions (lines 101-143), calculates confidence scores from test metrics (lines 362-378), auto-rollback on test failures >10% or coverage drops >5% (lines 185-248), persists checkpoint metadata to `.agent-loop/checkpoints/` (lines 383-392). Core safety feature for autonomous operation. |

## packages/plugins/src

| Path | Role | Highlights |
| --- | --- | --- |
| `packages/plugins/src/index.ts` | Export barrel | Re-exports plugin classes and utilities for convenient imports. |
| `packages/plugins/src/planner.ts` | Claude-powered planner | Generates implementation plans from issue context, validates schema, saves artifacts, and exposes markdown formatter. |
| `packages/plugins/src/code-generator.ts` | Claude code generator | Turns plans into multi-file TypeScript projects, writes files to disk, and archives artifacts. |
| `packages/plugins/src/codex-code-generator.ts` | Codex-based generator | Mirrors the Claude generator but delegates implementation to the Codex CLI, including retry feedback wiring. |
| `packages/plugins/src/typescript-compiler.ts` | TypeScript validator | Runs `tsc --noEmit`, parses compiler errors into findings, and emits markdown reports. |
| `packages/plugins/src/test-runner.ts` | Bun test validator | Executes `bun test`, parses pass/fail output, and converts failures into structured findings. |
| `packages/plugins/src/visual-validation.ts` | Dual vision validator | Renders HTML to PNG, queries Claude + Codex vision prompts, reconciles disagreements, and can trigger escalation. |
| `packages/plugins/src/devtools-inspector.ts` | Playwright DOM validator | Measures layout constraints (margins, bounds) via headless Chromium and reports safe-area violations. |
| `packages/plugins/src/escalation-gate.ts` | GitHub escalation hook | Posts findings to GitHub issues when validators fail or disagree, respecting disable flags. |
| `packages/plugins/src/codex-review.ts` | Codex quality review | Loads generated files, prompts Codex for structured code-review feedback, and surfaces issues as findings. |
| `packages/plugins/src/report-writer.ts` | Report templating | Fills markdown templates for individual and combined validation reports and writes them under `.agent-loop/`. |
| `packages/plugins/src/prompts/planner-system.md` | Planner system prompt | Detailed instructions the planner sends to Claude, including repo layout and quality expectations. |
| `packages/plugins/src/prompts/code-generator-system.md` | Code generator prompt | Prescriptive guardrails for generated code—determinism, tests, documentation, formatting, etc. |

## packages/render/src

| Path | Role | Highlights |
| --- | --- | --- |
| `packages/render/src/screenshot.ts` | HTML→PNG renderer | Launches Playwright Chromium, captures full-page or selector-scoped screenshots, and logs console errors. |
| `packages/render/src/cli.ts` | CLI wrapper | Small executable that calls `renderFileToPng`, writes PNG beside the input, and logs size diagnostics. |

## scripts (TypeScript)

| Path | Role | Highlights |
| --- | --- | --- |
| `scripts/smoke-test-orchestrator.ts` | Orchestrator smoke test | Exercises full state transitions on a dummy issue and verifies queue persistence. |
| `scripts/test-autonomous-loop.ts` | Full-loop demo | Runs READY→REVIEW pipeline with real LLMs, printing progress and enforcing cleanup between iterations. |
| `scripts/test-e2e-retry.ts` | E2E retry stress test | Drives the entire loop against a retry-heavy issue, tracking attempts, artifacts, and retry logs. |
| `scripts/test-retry-loop.ts` | Lightweight retry demo | Seeds a retry issue and watches the orchestrator bounce between implement and verify on failure. |
| `scripts/test-planner.ts` | Planner integration check | Calls the planner via the orchestrator, inspects generated markdown artifacts, and reports complexity. |
| `scripts/test-code-generator.ts` | Codegen integration check | Ensures generated files are written, artifacts saved, and placeholder content flagged. |
| `scripts/test-codex-integration.ts` | Codex-specific pipeline | Verifies Codex replaces the Claude generator and that the implement stage produces files. |
| `scripts/test-visual-validation.ts` | Visual validator probe | Runs the dual-model vision plugin on the wordsearch fixture and outputs detailed findings. |
| `scripts/test-devtools-inspector.ts` | DOM validator probe | Executes the Playwright-based margin checks and prints summaries. |
| `scripts/test-devtools-invalid.ts` | Negative DOM case | Confirms invalid fixture triggers margin errors in the DevTools inspector. |
| `scripts/test-claude-auth.ts` | Claude auth smoke test | Uses `@anthropic-ai/sdk` to verify API key access via a simple prompt. |
| `scripts/test-escalation.ts` | Escalation gate demo | Posts synthetic findings to a GitHub issue (if enabled) to validate escalation behavior. |
| `scripts/test-rollback-integration.ts` | **RollbackManager integration test** | **[NEW]** Verifies RollbackManager instantiation, checkpoint creation with git commits, rollback decision logic (10% threshold), checkpoint persistence, and orchestrator integration. Runs in <1s without external LLM calls. |

## scripts (utility)

| Path | Role | Highlights |
| --- | --- | --- |
| `scripts/validate-stage.ts` | Stage-by-stage harness | Runs planner, code generator, and Codex review individually to verify toolchain setup. |
| `scripts/verify-setup.ts` | Environment verifier | Confirms Bun, Claude CLI, Codex CLI, Playwright, and required config files are present before running workflows. |
| `scripts/setup-playwright.sh` | Browser installer | Installs Playwright Chromium and runs a smoke test to confirm headless launches succeed. |
| `scripts/analyze-retry-logs.sh` | Retry analytics | Uses `jq` to summarise retry JSONL logs (counts, sources, success rates) for troubleshooting. |

## tests

| Path | Role | Highlights |
| --- | --- | --- |
| `tests/retry-loop.test.ts` | Automated retry tests | Bun test suite using mocks to ensure verify/review findings flow back into implement retries and metadata persists. |
| `tests/mocks/mock-planner.ts` | Planner mock | Returns deterministic plan objects for testing without hitting Claude. |
| `tests/mocks/mock-code-generator.ts` | Codegen mock | Captures previous-error feedback to assert retry wiring. |
| `tests/mocks/mock-failing-validator.ts` | Validator mock helpers | Provides configurable pass/fail validators plus convenience constructors for TypeScript/test/review scenarios. |

## Other top-level utilities

| Path | Role | Highlights |
| --- | --- | --- |
| `test-codex-direct.ts` | Minimal Codex probe | Directly invokes `codex exec` with a tiny prompt to debug CLI/JSON output handling. |
| `smoke-tests.sh` | Comprehensive smoke runner | Sequentially checks renderer CLI, Claude vision wrapper, plugin integration, and other prerequisites. |

## Examples directory (overview)

The `examples/` tree contains multiple reference and regression fixtures (e.g., `wordsearch`, `sudoku-generator`, `retry-utility`). Each subproject follows the generator + renderer + tests pattern described in `packages/plugins/src/prompts/planner-system.md`. They serve as both training data for prompts and as fixtures for manual validation scripts.

## Documentation files

| Path | Role | Highlights |
| --- | --- | --- |
| `CLAUDE.md` | Project overview for Claude Code | Context document describing ADLS architecture, dual-doc structure (doc.md + doc2.md), tooling stack, and common commands. Read this first for project orientation. |
| `DEV_PLAN.md` | Development plan and workflows | Comprehensive guide covering implementation phases, daily workflows, architecture details, and cross-agent validation strategy (Claude + Codex). |
| `DEV_PLAN_CODEX_VALIDATION.md` | Codex CLI integration guide | Validated reference for Codex models (gpt-5-codex, gpt-4.1, gpt-4.1-mini), commands, patterns, and integration with Claude-based orchestration. |
| `ROADMAP.md` | **Phase tracking and timeline** | **[NEW]** Complete development roadmap from Phase 2C (80% complete) through Phase 5 (production deployment), including metrics, risks, and resource requirements. |
| `VALIDATION_SUMMARY.md` | **E2E test results** | **[NEW]** Documents Phase 2C VERIFY→REVIEW validation completion with test results, performance metrics, artifacts list, and acceptance criteria checklist. All tests passing. |
| `ROLLBACK_IMPLEMENTATION.md` | **RollbackManager specification** | **[NEW]** Complete implementation guide for the RollbackManager including architecture, API reference, integration points, test results, and usage examples. Documents completion of Issue #16 (Phase 3 CRITICAL priority). |
| `README.md` | Quick start guide | Brief project identifier with installation, usage, and feature overview. |
| `doc.md` | Master architecture spec (8,818 lines) | Complete autonomous development system specification covering all 7 lifecycle stages, core components (queue, dependency graph, rollback, feedback loop), and multi-model validation. |
| `doc2.md` | Vertical slice implementation (821 lines) | Runnable Bun/TypeScript monorepo spec implementing VERIFY→REVIEW stages only for visual/print artifacts. Concrete plugins for KDP puzzle validation. |
