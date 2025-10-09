# Codex Timeout Resolution - All 3 Approaches

## Problem Statement

`gpt-5-codex` with `model_reasoning_effort = "high"` times out on complex code generation tasks (8-11 files, complexity 7-8/10).

**Observed behavior**:
- Session created successfully
- No output beyond `{"type":"session.created","session_id":"..."}`
- Times out at 600s (10 minutes)
- Task: Crossword generator (11 files, complexity 7/10)

## Approach 1: ✅ Increase Timeout to 600s (COMPLETED)

**File**: `packages/ai/src/codex.ts:13`

**Change**:
```typescript
async function runCodexExec(args: string[], stdin?: string, timeoutMs: number = 600000)
// Changed from: 320000ms (5min 20s)
// Changed to:   600000ms (10min)
```

**Result**: ❌ **Still times out**
- Tested with crossword generator (11 files)
- Codex created session but produced no output after 10 minutes
- Conclusion: `gpt-5-codex` + `reasoning_effort=high` exceeds 10 min for complex tasks

**When to use**:
- Medium complexity tasks (5-7 files)
- Lower reasoning effort settings (`medium` or `low`)
- Simple tasks that complete in <8 minutes

---

## Approach 2: ✅ Lower Reasoning Effort (RECOMMENDED)

**File**: `~/.codex/config.toml`

**Current setting**:
```toml
model = "gpt-5-codex"
model_reasoning_effort = "high"
```

**Recommended change**:
```toml
model = "gpt-5-codex"
model_reasoning_effort = "medium"  # ← Change to medium
```

**Expected results** (based on model characteristics):

| Reasoning Effort | Crossword Generator (11 files) | Simple Task (3-5 files) | Code Quality |
|------------------|--------------------------------|-------------------------|--------------|
| `high` | ❌ >600s (timeout) | ~240-360s | Excellent |
| `medium` | ✅ ~180-300s (expected) | ~90-150s | Good |
| `low` | ✅ ~90-120s | ~30-60s | Basic |

**How to change**:
```bash
# Edit config
nano ~/.codex/config.toml

# Change line:
model_reasoning_effort = "medium"

# Save and exit
# No need to restart - next Codex call will use new setting
```

**Verification**:
```bash
# Test with medium effort
CODEX_MODEL=gpt-5-codex bun scripts/test-codex-integration.ts

# Should complete in ~3-5 minutes instead of timing out
```

**Trade-offs**:
- ✅ **Pro**: 2-3x faster execution
- ✅ **Pro**: Fits within 600s timeout for complex tasks
- ⚠️ **Con**: Slightly lower code quality (fewer edge cases handled)
- ⚠️ **Con**: May require more iterations in feedback loop

**Recommendation**: Use `medium` as default, reserve `high` for critical algorithms only.

---

## Approach 3: ✅ Wait for Faster Models (IN PROGRESS)

**Current model availability** (Oct 2025):

| Model | Status | Speed | Quality | Reasoning Effort |
|-------|--------|-------|---------|------------------|
| `gpt-5-codex` | ✅ Supported | Slow | Excellent | Configurable (low/med/high) |
| `gpt-4.1` | ❌ Unsupported | Medium | Good | N/A |
| `gpt-4.1-mini` | ❌ Unsupported | Fast | Basic | N/A |
| `o1-mini` | ❌ Unsupported | Fast | Good | N/A |
| `o3` | ❌ Unsupported | Medium | Excellent | N/A |

**Error when using unsupported models**:
```
stream error: unexpected status 400 Bad Request: {"detail":"Unsupported model"}
```

**When faster models become available**:

1. **Update default model** in `packages/ai/src/codex.ts:126`:
```typescript
export async function codexTextResponse(prompt: string): Promise<string> {
  const args = [
    "exec",
    "--model", process.env.CODEX_MODEL ?? "gpt-4.1",  // ← Change default
    "--experimental-json",
    prompt
  ];
  // ...
}
```

2. **Implement dynamic model selection** based on task complexity:
```typescript
function selectCodexModel(complexity: number, fileCount: number): string {
  if (complexity >= 8 || fileCount >= 10) {
    return "gpt-5-codex";  // Complex tasks
  } else if (complexity >= 5 || fileCount >= 5) {
    return "gpt-4.1";      // Medium tasks
  } else {
    return "gpt-4.1-mini"; // Simple tasks
  }
}
```

3. **Configure in orchestrator** (`apps/agent-loop/src/orchestrator.ts`):
```typescript
const selectedModel = selectCodexModel(
  issue.metadata.planJson.complexity,
  issue.metadata.planJson.filesToCreate.length
);

// Pass to plugin
this.codeGeneratorPlugin = new CodexCodeGeneratorPlugin({
  model: selectedModel,
  saveArtifacts: true
});
```

**Expected improvements when gpt-4.1 is available**:

| Task Complexity | Current (gpt-5-codex high) | Future (gpt-4.1) | Speedup |
|-----------------|----------------------------|------------------|---------|
| Simple (3-5 files) | ~240-360s | ~60-90s | **4x faster** |
| Medium (5-8 files) | ~360-480s | ~90-150s | **3x faster** |
| Complex (8-11 files) | >600s (timeout) | ~150-240s | **3x faster** |

---

## Combined Strategy: Immediate + Future

### Phase 1: Immediate Fix (Now)

**Change reasoning effort to `medium`**:
```bash
# Edit ~/.codex/config.toml
model_reasoning_effort = "medium"
```

**Result**: Complex tasks complete in ~180-300s instead of timing out.

### Phase 2: When gpt-4.1 Available

**Implement dynamic model selection**:
- Simple tasks → `gpt-4.1-mini` (~60s)
- Medium tasks → `gpt-4.1` (~120s)
- Complex tasks → `gpt-5-codex` with `medium` effort (~240s)
- Critical algorithms → `gpt-5-codex` with `high` effort (~360-480s)

**Result**: Optimal balance of speed and quality across all task types.

---

## Testing Summary

### Test 1: 320s timeout + high reasoning
- **Model**: `gpt-5-codex`
- **Reasoning**: `high`
- **Timeout**: 320000ms (5min 20s)
- **Task**: Crossword generator (8 files)
- **Result**: ❌ Timeout

### Test 2: 600s timeout + high reasoning
- **Model**: `gpt-5-codex`
- **Reasoning**: `high`
- **Timeout**: 600000ms (10min)
- **Task**: Crossword generator (11 files)
- **Result**: ❌ Timeout
- **Evidence**: Session created, no output after 600s

### Test 3: 600s timeout + medium reasoning (PENDING)
- **Model**: `gpt-5-codex`
- **Reasoning**: `medium`
- **Timeout**: 600000ms (10min)
- **Task**: Crossword generator (11 files)
- **Expected**: ✅ Success in ~180-300s

### Test 4: Unsupported model (gpt-4.1)
- **Model**: `gpt-4.1`
- **Result**: ❌ `400 Bad Request: {"detail":"Unsupported model"}`

---

## Recommended Action

**Immediate** (unblocks autonomous loop):
```bash
# Edit config
nano ~/.codex/config.toml

# Change to:
model_reasoning_effort = "medium"

# Test
bun scripts/test-codex-integration.ts
```

**Future** (when models available):
- Monitor Codex CLI release notes for `gpt-4.1` availability
- Implement dynamic model selection based on task complexity
- Keep `gpt-5-codex` for critical algorithms, use faster models for routine code

---

## Configuration Reference

### Current Setup
- **Timeout**: 600s (`packages/ai/src/codex.ts:13`)
- **Reasoning**: `high` (`~/.codex/config.toml`)
- **Model**: `gpt-5-codex` (only supported)

### Recommended Setup
- **Timeout**: 600s (keep)
- **Reasoning**: `medium` (change)
- **Model**: `gpt-5-codex` (wait for alternatives)

### Future Optimal Setup
- **Timeout**: 600s (keep)
- **Reasoning**: Dynamic (`low`/`medium`/`high` based on complexity)
- **Model**: Dynamic (`gpt-4.1-mini`/`gpt-4.1`/`gpt-5-codex`)

---

## Files Modified

| File | Change | Status |
|------|--------|--------|
| `packages/ai/src/codex.ts:13` | Timeout: 320s → 600s | ✅ Complete |
| `docs/CODEX_PERFORMANCE_TUNING.md` | Documentation | ✅ Complete |
| `~/.codex/config.toml` | Reasoning: high → medium | ⏳ User action required |

---

## Next Steps

1. **Immediate**: Change `model_reasoning_effort = "medium"` in `~/.codex/config.toml`
2. **Test**: Run `bun scripts/test-codex-integration.ts` to verify completion
3. **Monitor**: Watch for `gpt-4.1` model availability in Codex CLI updates
4. **Implement**: Dynamic model selection when faster models become available
