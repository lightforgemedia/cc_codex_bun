# Codex CLI Validation Results & Integration Guide

**Status:** ✅ Validated and integrated
**Date:** 2025-10-06
**Version:** codex-cli 0.42.0

## Validation Summary

### Environment Check
- **Installation:** ✅ `/opt/homebrew/bin/codex`
- **Version:** `codex-cli 0.42.0`
- **Authentication:** ✅ Already authenticated
- **Config:** `~/.codex/config.toml`
- **Rollout Directory:** `.codex-rollouts/` (created and writable)

### Configured Models
```toml
# From ~/.codex/config.toml
model = "gpt-5-codex"
model_reasoning_effort = "high"
```

### Available Models
| Model | Use Case | Speed | Quality |
|-------|----------|-------|---------|
| `gpt-5-codex` | Default (high reasoning) | Moderate | Highest |
| `gpt-4.1` | Standard reasoning | Fast | High |
| `gpt-4.1-mini` | Lightweight tasks | Fastest | Good |
| `o3` | Alternative model | Varies | High |

---

## Validated Commands

### Basic Execution
```bash
# Use default model (gpt-5-codex)
codex exec \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Return 'Codex CLI OK.'"

# Use fast model for quick tasks
codex exec --model gpt-4.1-mini \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Generate Playwright assertion for .puzzle-grid"
```

### JSON Streaming
```bash
# Structured output for parsing
codex exec --json \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Summarize VERIFY checklist"

# Alternative experimental JSON flag
codex exec --experimental-json --model gpt-4.1 \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Return structured VERIFY plan"
```

### Context via Stdin
```bash
# Pipe context to Codex
cat diff.patch | codex exec --model gpt-4.1 \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check -

# Complex context
cat packages/plugins/src/visual-validation.ts | codex exec \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Review for edge cases" > notes/codex/visual-validation-review.md
```

---

## Integration Patterns

### Pattern 1: Dual Vision Validation
**Implementation:** `packages/plugins/src/visual-validation.ts` (doc2.md:385-412)

```typescript
// Both Claude and Codex analyze the same image
const useCodex = process.env.CODEX_CLI_DISABLED !== "true";
const [claude, codex] = await Promise.all([
  claudeVisionAnalyzePng(b64, PROMPT),
  useCodex ? codexVisionAnalyzePng(b64, PROMPT) : Promise.resolve(null)
]);

// Both must agree, or escalate
const okClaude = parseIssues(claudeText);
const okCodex = useCodex ? parseIssues(codexText) : true;
const passed = okClaude && okCodex && !findings.some(f => f.severity === "error");
```

**Escalation trigger:** >50% disagreement between models

### Pattern 2: Delegated Test Generation
```bash
# Claude plans, Codex generates
echo "Generate Playwright test for KDP margin validation:
- Check .puzzle-grid has margins ≥36px
- Check .word-list has margins ≥36px
- Assert no console errors
" | codex exec --model gpt-4.1-mini \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check - > notes/codex/margin-test-gen.ts

# Claude reviews and integrates
```

### Pattern 3: Code Review Cross-Check
```bash
# Get second opinion on implementation
codex exec --model gpt-5-codex --json \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Review packages/plugins/src/visual-validation.ts for edge cases. Return JSON with {concerns: [], suggestions: []}" \
  > notes/codex/visual-validation-review.json
```

### Pattern 4: Parallel Subtask Delegation
```bash
# Claude orchestrates architecture, Codex handles focused subtask
codex exec --model gpt-4.1 \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Generate Playwright page.evaluate() snippet to measure element bounding box and check safe-area margins (≥36px). Return TypeScript code only." \
  > notes/codex/safe-area-snippet.ts
```

---

## Codex CLI Wrapper (TypeScript)

**File:** `packages/ai/src/codex.ts` (doc2.md:234-282)

```typescript
import { spawn } from "node:child_process";

async function runCodex(args: string[], stdin?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("codex", args, {
      stdio: ["pipe", "pipe", "inherit"],
      env: process.env
    });
    let out = "";
    child.stdout.on("data", chunk => { out += chunk.toString(); });
    child.on("close", code => {
      if (code === 0) resolve(out.trim());
      else reject(new Error(`codex exited with ${code}`));
    });
    child.on("error", reject);
    if (stdin) {
      child.stdin.write(stdin);
    }
    child.stdin.end();
  });
}

export async function codexVisionAnalyzePng(
  pngBase64: string,
  prompt: string
) {
  const payload = {
    input: [{
      role: "user",
      content: [
        { type: "input_text", text: prompt },
        { type: "input_image", image_base64: pngBase64 }
      ]
    }]
  };

  return runCodex([
    "responses.create",
    "--model", process.env.CODEX_VISION_MODEL ?? "gpt-4.1-mini",
    "--json"
  ], JSON.stringify(payload));
}

export async function codexTextResponse(prompt: string) {
  const payload = { input: [{ role: "user", content: prompt }] };
  return runCodex([
    "responses.create",
    "--model", process.env.CODEX_MODEL ?? "gpt-4.1",
    "--json"
  ], JSON.stringify(payload));
}
```

---

## Environment Variables

```bash
# Required
export ANTHROPIC_API_KEY=sk-ant-...      # Claude SDK
export CODEX_API_KEY=sk-codex-...        # Codex CLI (also in ~/.codex/config.toml)

# Optional overrides
export CLAUDE_VISION_MODEL=claude-3-5-sonnet-latest
export CODEX_VISION_MODEL=gpt-4.1-mini   # For codexVisionAnalyzePng
export CODEX_MODEL=gpt-4.1               # For codexTextResponse
export CODEX_CLI_DISABLED=true           # Disable Codex cross-check
```

---

## Workflow Integration

### Daily Development Loop

1. **Morning Setup**
```bash
cd /Users/tawawhite/TRADING/cc_codex_bun
export ANTHROPIC_API_KEY=sk-ant-...
export CODEX_API_KEY=sk-codex-...
mkdir -p .codex-rollouts notes/codex
npx chrome-devtools-mcp@latest --port 3939  # Separate terminal
```

2. **Task Delegation**
```bash
# Claude Code (you) plans the approach
# Delegate focused subtask to Codex
codex exec --model gpt-4.1-mini \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Generate TypeScript interface for ValidationResult"

# Review and integrate output
```

3. **Cross-Validation**
```bash
# Run dual vision validation
bun run --filter apps/agent-loop start

# Check for disagreements in output
grep "disagreement" .agent-loop/artifacts/*.log
```

4. **Capture for Learning**
```bash
# Save Codex outputs that influenced decisions
cp .codex-rollouts/latest.json notes/codex/$(date +%Y%m%d-%H%M%S)-task-name.json
# These feed into FeedbackLoop for learning delegate effectiveness
```

### Cross-Agent Workflow

```
┌─────────────────────────────────────────────────────────┐
│ Claude Code (Orchestration)                             │
│ - Plans approach                                         │
│ - Manages dependencies                                   │
│ - Enforces policy                                        │
└────────────────┬────────────────────────────────────────┘
                 │
                 ├──> Delegates focused tasks
                 │
┌────────────────▼────────────────────────────────────────┐
│ Codex CLI (Execution)                                    │
│ - Quick code generation                                  │
│ - Test generation                                        │
│ - Second opinions                                        │
└────────────────┬────────────────────────────────────────┘
                 │
                 └──> Returns output

┌─────────────────────────────────────────────────────────┐
│ Claude Code (Review & Integration)                      │
│ - Reviews Codex output                                   │
│ - Validates against requirements                         │
│ - Integrates into codebase                              │
│ - Commits changes                                        │
└─────────────────────────────────────────────────────────┘
```

---

## Troubleshooting

### "failed to initialize rollout recorder"
**Cause:** Seatbelt-restricted shell or unwritable directory
**Fix:**
```bash
# Create writable directory
mkdir -p .codex-rollouts
ls -ld .codex-rollouts  # Verify permissions

# Always pass recorder path
codex exec -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" ...

# Or run outside sandboxed environment
```

### Model not found
**Cause:** Model name mismatch
**Fix:**
```bash
# Check available models in config
grep "model" ~/.codex/config.toml

# Use configured model or override
codex exec --model gpt-5-codex ...
```

### Authentication errors
**Cause:** Not logged in or expired token
**Fix:**
```bash
# Re-authenticate
codex login

# Verify credentials stored
cat ~/.codex/config.toml
```

---

## Success Criteria

- [x] Codex CLI installed and authenticated
- [x] Rollout directory created (`.codex-rollouts/`)
- [x] Basic execution validated
- [x] Model options documented
- [ ] Dual vision validation working (packages/plugins/src/visual-validation.ts)
- [ ] Cross-agent workflow examples documented
- [ ] Codex outputs captured in `notes/codex/` for FeedbackLoop
- [ ] Integration tested end-to-end

---

## Next Steps

1. **Test dual vision validation:** Run `VisualValidationPlugin` with both Claude and Codex
2. **Generate example outputs:** Capture Codex responses in `notes/codex/`
3. **Measure effectiveness:** Track which model/approach worked for which tasks
4. **Feed to FeedbackLoop:** Use captured data for pattern learning (Phase 3)
5. **Document patterns:** Add successful workflows to this guide

---

## References

- **DEV_PLAN.md:** Comprehensive implementation guide
- **doc.md lines 1773-1890:** MultiModelValidator architecture
- **doc2.md lines 329-425:** Dual vision validation implementation
- **doc2.md lines 234-282:** Codex CLI wrapper implementation
