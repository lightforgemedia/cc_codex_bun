# Real-World Validation Guide

## Overview

Now that the retry loop is complete with deterministic tests passing, we can validate it with **real LLM calls** (Claude SDK + Codex CLI).

**Status**: ✅ Ready for controlled validation
**Prerequisites**: Environment verified (Claude token, Codex CLI, Playwright)

---

## Safety Guidelines

### 🛡️ Cost Controls

**Before running any validation:**

1. **Set budget limits** at https://console.anthropic.com/settings/limits
2. **Start small**: Test individual stages before full pipeline
3. **Monitor costs**: Check https://console.anthropic.com/ during runs
4. **Use maxAttempts: 2**: Limit retries to avoid runaway costs

### 📊 Expected Costs (Estimates)

| Stage | Model | Tokens (approx) | Cost (approx) |
|-------|-------|----------------|---------------|
| PLAN | Claude Sonnet 3.5 | 1,500 input + 800 output | $0.008 |
| IMPLEMENT | Codex (gpt-4.1-mini) | 2,000 input + 1,200 output | $0.002 |
| REVIEW | Codex (gpt-4.1-mini) | 1,500 input + 600 output | $0.001 |
| **Full pipeline** | Mixed | ~5,000 total | **~$0.011** |
| **With 1 retry** | Mixed | ~10,000 total | **~$0.022** |

**Budget recommendation**: Start with $1 limit, increase as needed.

---

## Validation Approach

### Phase 1: Individual Stage Validation ⬅️ **START HERE**

Test each stage independently to verify LLM integrations work correctly.

**Command**:
```bash
# Test PLAN stage only (cheapest, ~$0.008)
bun scripts/validate-stage.ts plan

# Test PLAN + IMPLEMENT stages (~$0.010)
bun scripts/validate-stage.ts implement

# Test all stages (PLAN + IMPLEMENT + REVIEW, ~$0.011)
bun scripts/validate-stage.ts all
```

**What it validates**:
- ✅ Claude SDK integration (uses ~/.claude.json token)
- ✅ Codex CLI integration (uses ~/.codex/config.toml)
- ✅ Plugin execution with real LLMs
- ✅ Output structure matches expectations
- ✅ Cost per stage

**Expected output**:
```
🧪 Stage-by-Stage Validation
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🧠 Testing PLAN stage (Claude SDK)...
📤 Sending request to Claude SDK...
✅ Plan generated successfully (3200ms)

📋 Plan Summary:
   Summary: Create exponential backoff retry utility
   Steps: 5
   Files to create: 4
   Complexity: 3/10

📄 Files to create:
   - examples/retry-utility/src/index.ts
   - examples/retry-utility/tests/index.test.ts
   - examples/retry-utility/package.json
   - examples/retry-utility/README.md

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📊 VALIDATION SUMMARY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🧠 PLAN: ✅ Success
   Duration: 3200ms

⏱️  Total Duration: 3.2s
```

**If stage validation fails:**
1. Check ~/.claude.json exists (run `claude setup-token` if missing)
2. Check Codex CLI login (run `codex login` if needed)
3. Review error messages for API rate limits or auth issues

---

### Phase 2: Full Pipeline with Retry Loop

Once individual stages work, test the complete autonomous pipeline.

**Command**:
```bash
# Run full pipeline with retry loop (max cost: ~$0.05)
bun scripts/test-e2e-retry.ts
```

**What it validates**:
- ✅ Full state machine (ready → plan → implement → verify → review → integrate → done)
- ✅ Retry loop with feedback merging
- ✅ Structured logging of retry events
- ✅ Queue persistence across iterations
- ✅ Max attempts escalation

**Expected flow**:
```
Iteration 1 - Current state: ready
   → Transitions to: plan

Iteration 2 - Current state: plan
   → Plan generated
   → Transitions to: implement

Iteration 3 - Current state: implement
   → Code generated
   → Transitions to: verify

Iteration 4 - Current state: verify
   → Verification passed
   → Transitions to: review

Iteration 5 - Current state: review
   → Review passed
   → Transitions to: integrate

Iteration 6 - Current state: integrate
   → PR prepared
   → Transitions to: done

✅ Pipeline completed successfully!
```

**If retry loop triggers**:
```
Iteration 4 - Current state: verify
   ❌ VERIFY stage failed - code has errors
   → Will retry from IMPLEMENT (attempt 1/2)

Iteration 5 - Current state: implement
   🔄 Retry attempt 2 with feedback:
      1 error(s) from VERIFY stage
   → Code generated with corrections
   → Transitions to: verify

Iteration 6 - Current state: verify
   ✅ Verification passed
   → Transitions to: review
```

---

### Phase 3: Visual Validation (Wordsearch/Sudoku)

Test with actual KDP puzzle page validation (requires rendered HTML).

**Command**:
```bash
# Validate wordsearch puzzle page (visual + DevTools)
GITHUB_ESCALATION_DISABLED=true bun apps/agent-loop/src/main.ts \
  examples/wordsearch/page.html 9002

# Validate wordsearch with intentional errors (should trigger retry)
GITHUB_ESCALATION_DISABLED=true bun apps/agent-loop/src/main.ts \
  examples/wordsearch/bad-margins.html 9003
```

**What it validates**:
- ✅ Playwright rendering
- ✅ Claude Vision API for visual validation
- ✅ DevTools inspection plugin
- ✅ Retry loop with visual feedback
- ✅ Print-ready page validation (margins, clipping, grid alignment)

---

## Monitoring During Validation

### 1. Watch Retry Events Live

```bash
# In separate terminal
tail -f .agent-loop/e2e-retry-events.jsonl | jq .
```

**Look for**:
- `type: "stage_failure"` - Stage failed, will retry
- `type: "retry_transition"` - Transitioning back to implement
- `findings.sources` - Shows verify vs review errors
- `type: "retry_success"` - Retry succeeded
- `type: "max_attempts"` - Escalated to failed

### 2. Analyze Retry Patterns

```bash
# After test completes
bash scripts/analyze-retry-logs.sh .agent-loop/e2e-retry-events.jsonl
```

**Key metrics**:
- Success rate (retries that succeeded)
- Merged feedback cases (both verify and review)
- Average attempts before success
- Max attempts failures

### 3. Cost Tracking

```bash
# Check Anthropic console
open https://console.anthropic.com/settings/usage

# Check Codex costs (if using paid tier)
codex usage
```

---

## Validation Checklist

### ✅ Pre-Flight

- [ ] Budget limits set at console.anthropic.com
- [ ] Environment verified (run `scripts/validate-stage.ts plan` first)
- [ ] Monitoring terminal ready (`tail -f .agent-loop/e2e-retry-events.jsonl | jq .`)
- [ ] Cost baseline noted (current usage before test)

### ✅ Stage Validation

- [ ] PLAN stage works with Claude SDK
- [ ] IMPLEMENT stage works with Codex CLI
- [ ] REVIEW stage works with Codex CLI
- [ ] Generated files match expected structure
- [ ] No auth errors or rate limits

### ✅ Retry Loop Validation

- [ ] Full pipeline reaches "done" state
- [ ] Retry loop triggers on validation failure
- [ ] Feedback merged from verify + review stages
- [ ] Code generator receives previousErrors
- [ ] Max attempts escalation works
- [ ] Queue persists across iterations
- [ ] Structured logs capture all events

### ✅ Visual Validation (Optional)

- [ ] Playwright renders puzzle page
- [ ] Claude Vision validates visual correctness
- [ ] DevTools inspector checks DOM/console
- [ ] Retry loop handles visual feedback
- [ ] Bad margins detected and trigger retry

---

## Troubleshooting

### "Cannot find module '@adls/core/types'"

**Fix**: Build packages first
```bash
bun run build
```

### "Failed to fetch from Claude API"

**Fix**: Check token
```bash
cat ~/.claude.json
# Should show: {"sessionKey": "sk-ant-..."}

# If missing:
claude setup-token
```

### "Codex command not found"

**Fix**: Install Codex CLI
```bash
# macOS
brew install codex-cli

# Or direct download
curl -fsSL https://get.codex.dev | sh

# Authenticate
codex login
```

### "Rate limit exceeded"

**Fix**: Wait and retry, or increase tier at console.anthropic.com

### "Verification always fails"

**Possible causes**:
1. Generated code has syntax errors (check artifacts in `.agent-loop/artifacts/`)
2. Test validator plugin not finding project (check `projectPath` in logs)
3. TypeScript config mismatch (check examples/*/tsconfig.json)

**Debug**:
```bash
# Run TypeScript compiler manually on generated code
cd examples/retry-utility
npx tsc --noEmit
```

---

## Success Criteria

### Minimum Viable Validation ✅

- [ ] Individual stages complete without errors
- [ ] Full pipeline reaches "done" state at least once
- [ ] Retry loop triggers and succeeds at least once
- [ ] Structured logs show correct merged feedback
- [ ] Total cost < $1 for all validation runs

### Comprehensive Validation ✅

- [ ] 5+ successful pipeline runs (different issues)
- [ ] 3+ successful retries with feedback
- [ ] 1+ max attempts escalation (intentional failure)
- [ ] Visual validation with puzzle pages
- [ ] Queue persistence validated across restarts
- [ ] Cost per issue < $0.10

---

## Next Steps After Validation

Once validation succeeds:

1. **Document findings** - Success rates, common failure modes, cost per issue
2. **Tune parameters** - Adjust maxAttempts, retry thresholds based on data
3. **Add quality gates** - Pre-commit hooks, coverage minimums, risk scoring
4. **Enable GitHub integration** - Real issue fetching, PR creation, auto-merge
5. **Scale testing** - Process multiple issues concurrently
6. **Production deployment** - Docker, CI/CD, monitoring

---

## Quick Start (Recommended Path)

```bash
# 1. Verify environment (free, no API calls)
echo "Checking environment..." && \
  [ -f ~/.claude.json ] && echo "✅ Claude ready" || echo "❌ Run: claude setup-token" && \
  which codex && echo "✅ Codex ready" || echo "❌ Install Codex CLI"

# 2. Test PLAN stage only (~$0.008)
bun scripts/validate-stage.ts plan

# 3. If plan succeeds, test all stages (~$0.011)
bun scripts/validate-stage.ts all

# 4. If all stages succeed, run full pipeline (~$0.05)
bun scripts/test-e2e-retry.ts

# 5. Analyze results
bash scripts/analyze-retry-logs.sh .agent-loop/e2e-retry-events.jsonl
```

---

**Status**: Ready for validation
**Next Command**: `bun scripts/validate-stage.ts plan`
**Estimated Cost**: $0.008 (PLAN stage only)

🚀 Good luck!
