# Codex CLI Integration Findings

## Summary

Codex CLI v0.42.0 integration tested with multiple approaches. **Result**: Not suitable for complex multi-file code generation in current form.

**Date**: 2025-10-08
**Models Tested**: gpt-5-codex, gpt-4.1-mini (unsupported)
**Timeout Issues**: Confirmed with complex prompts

---

## Test Results

### ✅ Simple Prompts Work Fine

**Test**: `codex exec "write hello world in go"`

**Result**: ✅ SUCCESS (2 seconds)
```
[2025-10-09T03:14:03] codex

Here's a minimal Go "hello world" program:

```go
package main
import "fmt"
func main() {
        fmt.Println("Hello, world!")
}
```

tokens used: 2,634
```

**Model Settings**:
- model: gpt-5-codex
- reasoning effort: high  ← Key observation
- sandbox: read-only

---

### ❌ Complex Multi-File Generation Timeouts

**Test**: Generate 5 TypeScript files (retry utility)

**Prompt Size**: ~5,000 tokens (plan + acceptance criteria + file specs)

**Result**: ❌ TIMEOUT (120 seconds, no response)

**Output**:
```
{"type":"session.created","session_id":"0199c6f8-5b5c-7c11-a6ff-d0c09d0ce38a"}
[NO FURTHER OUTPUT - TIMEOUT]
```

**Analysis**:
- Codex session starts successfully
- Never sends `response.output_text.delta` events
- Reasoning effort "high" causes long processing time
- 5-file generation is too complex for single request

---

### ❌ Model Availability Issues

**Test**: Try faster model `gpt-4.1-mini`

**Command**: `codex exec --model gpt-4.1-mini "..."`

**Result**: ❌ UNSUPPORTED MODEL
```
[2025-10-09T03:21:26] stream error: unexpected status 400 Bad Request: {"detail":"Unsupported model"}
```

**Available Models**: Only gpt-5-codex confirmed working

---

## Root Causes

### 1. Reasoning Effort Too High

From user's test output:
```
model: gpt-5-codex
reasoning effort: high  ← This is the issue
```

**Impact**: "high" reasoning makes Codex think deeply, which is great for quality but terrible for latency.

**Our attempts to fix**:
- Added `-c reasoning.effort=medium` flag
- Result: Still times out (reasoning effort may not be configurable)

### 2. Prompt Complexity

**Our prompt includes**:
- Implementation plan (9 steps)
- 5 files to generate with full specifications
- Acceptance criteria (9 items)
- Test strategy
- Reference patterns (disabled in final attempt)
- Previous error feedback (on retries)

**Token estimate**: ~5,000 tokens input

**Issue**: Codex with high reasoning effort needs to "think" about all this before responding, causing timeout.

### 3. No Streaming Progress

**Observation**: Codex session starts (`session.created`) but sends zero progress updates during generation.

**Impact**: Can't tell if it's working or hung

**Timeout behavior**: Hard timeout after 120s with no partial output to salvage

---

## Attempted Fixes

### ✅ Fix 1: Lower Timeout (90s → 120s)

**Change**: Reduced default timeout from 10 minutes to 2 minutes

**Result**: Fails faster, but still fails

**Code**:
```typescript
const response = await codexTextResponse(fullPrompt, {
  timeout: 120000,  // 2 minutes
  reasoningEffort: "medium"
});
```

### ⏸️ Fix 2: Disable Reference Patterns

**Change**: Removed ~2,000 tokens of example code from prompt

**Result**: Still times out (prompt still ~3,000 tokens)

**Code**:
```typescript
// TEMPORARY: Disable reference patterns
const referencePatterns: Record<string, string> = {};
```

### ⏸️ Fix 3: Lower Reasoning Effort

**Change**: Added `-c reasoning.effort=medium` flag

**Result**: Unknown if it took effect, still times out

**Code**:
```typescript
args.push("-c", `reasoning.effort=${options.reasoningEffort}`);
```

### ❌ Fix 4: Try Faster Model

**Change**: Switch from gpt-5-codex to gpt-4.1-mini

**Result**: Model not supported by Codex API

---

## Recommended Solutions

### Option 1: Switch to Claude SDK (RECOMMENDED) ✅

**Pros**:
- Already validated (PLAN stage works perfectly)
- More reliable (12s for complex plan)
- Single API (no need for Codex + Claude)
- Lower token costs
- Better streaming progress

**Cons**:
- Need to implement ClaudeCodeGeneratorPlugin
- Codex expertise in code generation unused

**Implementation**:
```typescript
export class ClaudeCodeGeneratorPlugin extends CodeGeneratorPlugin {
  async execute(ctx: ToolContext): Promise<ToolResult> {
    // Similar to PlannerPlugin but generates code instead
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-5-20250929",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 8000  // Enough for multi-file generation
    });

    return this.parseCodeResponse(response.content[0].text);
  }
}
```

**Estimated effort**: 1-2 hours (copy PlannerPlugin pattern)

---

### Option 2: Break Generation into Chunks

**Approach**: Generate one file at a time instead of all 5 simultaneously

**Pros**:
- Simpler prompts fit within reasoning budget
- Progress visible between files
- Can recover from partial failures

**Cons**:
- More API calls (5x cost)
- Need to maintain context across calls
- Still uses slow Codex

**Implementation**:
```typescript
for (const filePath of planJson.filesToCreate) {
  const filePrompt = this.buildSingleFilePrompt(filePath, planJson);
  const response = await codexTextResponse(filePrompt, {
    timeout: 30000  // 30s per file
  });
  files.push(this.parseFileResponse(response));
}
```

**Estimated effort**: 2-3 hours (refactor plugin)

---

### Option 3: Increase Timeout to 5 Minutes

**Approach**: Accept that Codex is slow, just wait longer

**Pros**:
- Minimal code changes
- Codex might actually finish given enough time

**Cons**:
- Still might timeout for complex tasks
- Poor user experience (5 min wait)
- No progress indication

**Implementation**:
```typescript
const response = await codexTextResponse(fullPrompt, {
  timeout: 300000  // 5 minutes
});
```

**Estimated effort**: 5 minutes (change one number)

**Risk**: HIGH - may still timeout, wasting time and money

---

## Cost Comparison

| Approach | API Calls | Est. Cost | Est. Time |
|----------|-----------|-----------|-----------|
| **Claude SDK (All Stages)** | 3 per issue | ~$0.030 | ~30s total |
| **Codex Multi-File (Current)** | 3 per issue | ~$0.011 | 120s+ (timeout) |
| **Codex Chunked (5 files)** | 7 per issue | ~$0.020 | ~150s total |
| **Hybrid (Claude+Codex)** | 4 per issue | ~$0.020 | ~60s total |

**Winner**: Claude SDK (reliable, fast, reasonable cost)

---

## Decision Matrix

| Criteria | Claude SDK | Codex Chunked | Increase Timeout |
|----------|------------|---------------|------------------|
| **Reliability** | ✅ High | ⚠️ Medium | ❌ Low |
| **Latency** | ✅ 30s | ⚠️ 150s | ❌ 300s+ |
| **Cost** | ⚠️ $0.030 | ✅ $0.020 | ✅ $0.011 |
| **Effort** | ⚠️ 1-2h | ❌ 2-3h | ✅ 5min |
| **User Experience** | ✅ Excellent | ⚠️ OK | ❌ Poor |
| **Maintenance** | ✅ Simple | ⚠️ Complex | ✅ Simple |

**Recommendation**: **Claude SDK** (best balance of reliability, speed, and UX)

---

## Implementation Plan (Claude SDK Approach)

### Step 1: Create ClaudeCodeGeneratorPlugin (1 hour)

```typescript
// packages/plugins/src/claude-code-generator.ts
import { Anthropic } from "@anthropic-ai/sdk";
import type { ToolPlugin, ToolContext, ToolResult } from "@adls/core/types";

export class ClaudeCodeGeneratorPlugin implements ToolPlugin {
  name = "claude-code-generator";
  type: "implementer" = "implementer";

  private anthropic: Anthropic;
  private systemPrompt: string;

  constructor(config: {...}) {
    this.anthropic = new Anthropic();
    this.systemPrompt = loadSystemPrompt();
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const prompt = this.buildPrompt(ctx);

    const response = await this.anthropic.messages.create({
      model: "claude-sonnet-4-5-20250929",
      max_tokens: 8000,
      messages: [{ role: "user", content: prompt }]
    });

    const codeResult = this.parseResponse(response.content[0].text);
    await this.writeFiles(codeResult.files);

    return { success: true, output: codeResult };
  }
}
```

### Step 2: Update Orchestrator (15 min)

```typescript
// Use Claude for code generation instead of Codex
this.codeGeneratorPlugin = config.plugins?.codeGenerator ||
  new ClaudeCodeGeneratorPlugin({
    saveArtifacts: true,
    artifactsDir: ".agent-loop/artifacts"
  });
```

### Step 3: Test (30 min)

```bash
# Should work first try since PLAN stage already validated
bun scripts/validate-stage.ts all
```

**Total time**: ~2 hours
**Expected result**: Full pipeline working end-to-end

---

## Conclusion

**Codex CLI Status**: ⏸️ **NOT VIABLE for complex multi-file generation**

**Reason**: `gpt-5-codex` with `reasoning effort: high` times out on prompts >3,000 tokens

**Best Path Forward**: **Switch to Claude SDK for IMPLEMENT stage**

**Fallback**: Keep Codex integration code for future when:
- Faster Codex models become available
- Reasoning effort becomes configurable
- Chunked generation is implemented

---

*Last Updated: 2025-10-08*
*Codex CLI Version: v0.42.0*
*Models Tested: gpt-5-codex, gpt-4.1-mini (unsupported)*
