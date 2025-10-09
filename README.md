# cc_codex_bun

Autonomous Development Loop System (ADLS) - Multi-agent AI orchestration for autonomous GitHub issue processing.

## Current Status

✅ **Phase 2C (Multi-Agent Architecture) - COMPLETE**

**Full lifecycle implemented:**
```
READY → PLAN → IMPLEMENT → VERIFY → REVIEW → INTEGRATE → DONE
  ↓        ↓         ↓         ↓        ↓         ↓
BLOCKED FAILED   FAILED    FAILED   FAILED    FAILED
```

**Multi-Agent Architecture:**
- **Claude Sonnet 4.5** - Planning (PLAN stage)
- **Codex gpt-5-codex** - Code generation (IMPLEMENT stage)
- **Codex gpt-5-codex** - Code review (REVIEW stage)
- **Local validators** - TypeScript + Tests (VERIFY stage)

**Working:**
- ✅ Full 7-state lifecycle orchestration
- ✅ Feedback loop (VERIFY/REVIEW failures → IMPLEMENT retry with context)
- ✅ Metadata persistence across retries (max 3 attempts)
- ✅ Artifact generation (plan, code, review JSON)
- ✅ Validation reports (TypeScript errors, test failures, code quality)
- ✅ PR generation with metadata (INTEGRATE stage)
- ✅ Reference pattern loading (examples/sudoku-generator)
- ✅ Codex CLI integration with `--experimental-json` parsing

**Test it:**
```bash
# Full autonomous loop (PLAN → IMPLEMENT → VERIFY → REVIEW → INTEGRATE)
bun scripts/test-codex-integration.ts

# View queue state
cat .agent-loop/queue-state.json | jq '.issues[] | {id, state, title}'

# View artifacts
ls -lt .agent-loop/artifacts/ | head -5
```

**Known limitations:**
- Codex `gpt-5-codex` with `model_reasoning_effort=high` times out (>600s) for complex tasks
- **Solution**: Set `model_reasoning_effort=medium` in `~/.codex/config.toml` (2-3x faster)
- Only `gpt-5-codex` model currently supported (gpt-4.1/o1-mini return "Unsupported model")

**Not yet implemented:**
- DependencyGraph (blocks/depends-on relationships)
- RollbackManager (git snapshots, auto-rollback)
- Cost tracking, pattern learning
- WebSocket API, CLI commands

## 📚 Documentation

### 🌟 Start Here
- **[QUICK_REFERENCE.md](docs/QUICK_REFERENCE.md)** - Cheat sheet (commands, configs, flows)
- **[PHASE_2C_SUMMARY.md](docs/PHASE_2C_SUMMARY.md)** - Complete Phase 2C overview
- **[CLAUDE.md](CLAUDE.md)** - Project context for Claude Code

### 📊 Architecture & Workflow
- **[ARCHITECTURE_DIAGRAMS.md](docs/ARCHITECTURE_DIAGRAMS.md)** - 12 Mermaid flow diagrams
  - High-level architecture
  - State machine
  - Multi-agent workflow
  - Prompt construction
  - File creation
  - Feedback loop
  - Validation stack
  - And more...
- **[WORKFLOW_DETAILED.md](docs/WORKFLOW_DETAILED.md)** - Step-by-step walkthrough
  - Complete Issue #3000 example
  - Stage-by-stage breakdown with code
  - Prompt construction
  - Artifact generation
  - Timing analysis

### ⚡ Performance & Troubleshooting
- **[CODEX_PERFORMANCE_TUNING.md](docs/CODEX_PERFORMANCE_TUNING.md)** - Reasoning effort optimization
  - low/medium/high comparison
  - Speed vs quality tradeoffs
  - Recommended settings
- **[CODEX_TIMEOUT_RESOLUTION.md](docs/CODEX_TIMEOUT_RESOLUTION.md)** - Timeout fixes
  - All 3 approaches tested
  - Test results
  - Recommendations

### 📖 Implementation Guides
- **[DEV_PLAN.md](DEV_PLAN.md)** - Full development plan with phases
- **[DEV_PLAN_CODEX_VALIDATION.md](DEV_PLAN_CODEX_VALIDATION.md)** - Codex CLI integration guide
- **[IMPLEMENTATION_GUIDE.md](IMPLEMENTATION_GUIDE.md)** - Step-by-step build guide

### 📋 Specifications
- **[doc.md](doc.md)** - Complete architecture specification (72k tokens)
- **[doc2.md](doc2.md)** - Runnable vertical slice (VERIFY/REVIEW)

## Quick Start

```bash
# 1. Install dependencies
bun install
npx playwright install --with-deps

# 2. Set API keys
export ANTHROPIC_API_KEY=sk-ant-...

# 3. Configure Codex (recommended)
nano ~/.codex/config.toml
# Set: model_reasoning_effort = "medium"

# 4. Test multi-agent workflow
bun scripts/test-codex-integration.ts

# 5. View results
cat .agent-loop/queue-state.json | jq '.issues[]'
ls -lt .agent-loop/artifacts/
```

## Stack

- **Claude Sonnet 4.5** - Planning agent (via Agent SDK)
- **Codex gpt-5-codex** - Implementation + review agent (via CLI)
- **Bun** - Runtime, test runner, package manager
- **TypeScript** - Type checking validator
- **Playwright** - Browser automation (optional, for visual validation)

## Testing

### Setup (First Time)

Install Playwright browsers before running tests:

```bash
./scripts/setup-playwright.sh
```

This script:
- Installs Chromium revision 1194 (required for Playwright 1.56.0)
- Verifies Bun is in PATH
- Tests browser launch
- Confirms installation is working

**You must run this once before running smoke tests.**

### Smoke Tests

Run automated smoke tests to verify core functionality:

```bash
./smoke-tests.sh
```

The smoke test suite will automatically check for Playwright installation and prompt you to run the setup script if needed.

**What gets tested:**
- ✅ Renderer (HTML → PNG conversion)
- ✅ Claude vision wrapper (Agent SDK integration)
- ✅ VisualValidationPlugin (dual vision validation)
- ✅ DevToolsInspectorPlugin (DOM inspection)
- ✅ EscalationGatePlugin (GitHub escalation - disabled mode)
- ✅ TypeScript compilation (all packages)

### Troubleshooting

**If the setup script fails:**

```bash
# 1. Ensure Bun is in PATH
export PATH="$HOME/.bun/bin:$PATH"
which bun  # Should show: /Users/<you>/.bun/bin/bun

# 2. If browser fails to launch with quarantine errors
xattr -dr com.apple.quarantine ~/Library/Caches/ms-playwright

# 3. Manually reinstall browsers
bunx playwright install --with-deps chromium

# 4. Verify
./scripts/setup-playwright.sh
```

**Common issues:**
- `bun: command not found` → Add Bun to PATH (step 1 above)
- `Permission denied (1100)` or `bootstrap_check_in` → macOS quarantine (step 2 above)
- Missing Chromium → Reinstall browsers (step 3 above)

### Individual Component Tests

**Test Claude vision wrapper:**
```bash
cd packages/ai
bun src/test-vision-query.ts
```

**Test visual validation plugin:**
```bash
CODEX_CLI_DISABLED=true bun test-visual-validation.ts
```

**Test renderer:**
```bash
bun packages/render/src/cli.ts examples/wordsearch/page.html
# Creates examples/wordsearch/page.png
```
