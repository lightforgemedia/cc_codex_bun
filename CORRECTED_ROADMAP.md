# Corrected Roadmap - Autonomous Development Loop

## Current Status ✅

### **Already Fixed (2025-10-08)**
- [x] Merged verifyFindings + reviewFindings in handleImplement (orchestrator.ts:353-369)
- [x] Wired repoRoot to CodexReviewPlugin (orchestrator.ts:93-97)
- [x] Fixed retry state transitions (verify/review → implement)
- [x] Aligned IssueMetadata TypeScript types with runtime usage
- [x] Fixed artifact path mismatches

### **Verified Working**
- [x] State transitions: ready → plan → implement
- [x] Plugin initialization with correct config
- [x] Queue persistence and state management

---

## Immediate Priorities (This Week)

### 1. **Create Deterministic Test Infrastructure** 🔴 BLOCKING
**Why First:** Can't validate retry loop without deterministic tests (LLMs are flaky)

**Tasks:**
- [ ] Create mock validator plugins that return synthetic findings
- [ ] Create `tests/fixtures/broken-code/` with pre-written TypeScript errors
- [ ] Create `tests/fixtures/incomplete-code/` for review failures
- [ ] Build test harness that injects findings without LLM calls

**Acceptance Criteria:**
- Unit tests run in <1s with zero API calls
- Findings injection is deterministic and repeatable
- Can simulate verify failures, review failures, and combined scenarios

**Files to Create:**
```
tests/
  fixtures/
    broken-code/          # TypeScript errors, failing tests
    incomplete-code/      # Missing features, poor quality
  mocks/
    failing-validator.ts  # Mock plugin returning verify errors
    failing-reviewer.ts   # Mock plugin returning review errors
  retry-loop.test.ts      # Main retry validation tests
```

---

### 2. **Validate Retry Loop with Mocked Tests** 🔴 CRITICAL
**Depends On:** #1 (test infrastructure)

**Test Scenarios:**
```typescript
// Scenario 1: Verify failure → retry with verifyFindings
test("TypeScript errors trigger retry from implement", async () => {
  // Inject verifyFindings, assert they're passed to generator
});

// Scenario 2: Review failure → retry with reviewFindings
test("Code quality issues trigger retry from implement", async () => {
  // Inject reviewFindings, assert they're passed to generator
});

// Scenario 3: Combined failure → retry with BOTH
test("Sequential failures merge all findings", async () => {
  // Pass verify → fail review → assert BOTH findings merged
});

// Scenario 4: Max attempts respected
test("Failed retries escalate after maxAttempts", async () => {
  // Trigger 3 failures → assert state = "failed"
});
```

**Acceptance Criteria:**
- All 4 scenarios pass with mocked plugins
- Console output shows correct finding counts
- previousErrors in generator context contains merged findings
- State transitions match expected flow

---

### 3. **Make Retry Loop Observable** 🟡 HIGH
**Depends On:** #2 (validated retry loop)

**Why Now:** Only add metrics after loop is proven stable

**Tasks:**
- [ ] Add structured logging with retry attempt details
- [ ] Log which feedback source (verify vs review) was present
- [ ] Track stage duration for perf analysis
- [ ] Save retry history to artifacts for debugging

**Output Format:**
```json
{
  "issueId": 123,
  "attempt": 2,
  "stage": "implement",
  "feedback": {
    "verifyErrors": 3,
    "reviewErrors": 2,
    "totalFindings": 5
  },
  "duration": 45000,
  "timestamp": "2025-10-08T..."
}
```

**Do NOT Add Yet:**
- ❌ Retry success rate (needs real data from working retries)
- ❌ Cost tracking (needs working retry loop first)
- ❌ Prometheus/Grafana (premature - get basics working first)

---

## Short-Term Priorities (Next 2 Weeks)

### 4. **Validate with Real Code Generation** 🟢 MEDIUM
**Depends On:** #2, #3 (mocked tests pass, observability in place)

**Tasks:**
- [ ] Create integration test with real Codex calls (but controlled)
- [ ] Use test fixtures with known errors
- [ ] Verify Codex actually improves code on retry
- [ ] Measure actual retry success rate

**Budget:** Max $5 for test runs (use `gpt-4.1-mini` for cost control)

---

### 5. **Fix Metadata Persistence Edge Cases** 🟢 MEDIUM
**Why Now:** Multi-issue runs may corrupt state

**Issues to Address:**
- [ ] Verify queue-state.json survives concurrent writes
- [ ] Test multi-issue processing doesn't mix metadata
- [ ] Ensure findings arrays don't grow unbounded on repeated retries
- [ ] Add metadata cleanup after successful completion

---

### 6. **Complete Missing Prerequisites** 🟢 MEDIUM
**Before adding GitHub integration, concurrency, rollback**

**Tasks:**
- [ ] Verify repoRoot works from any execution directory
- [ ] Test queue persistence across orchestrator restarts
- [ ] Validate artifact paths are deterministic and don't conflict
- [ ] Ensure plugin initialization is idempotent

---

## Medium-Term Priorities (Next Month)

### 7. **GitHub Integration**
**Depends On:** #1-6 (stable retry loop, validated persistence)

- [ ] Fetch full issue details in handleReady
- [ ] Create PRs in handleIntegrate
- [ ] Auto-comment retry progress on issues
- [ ] Handle webhook events for new issues

### 8. **Concurrency & Priority Queue**
**Depends On:** #5, #6 (stable metadata, no race conditions)

- [ ] Process multiple issues respecting maxConcurrent
- [ ] Implement dependency graph (blocks, depends-on)
- [ ] Priority-based scheduling
- [ ] Deadlock detection for circular dependencies

### 9. **Rollback Manager**
**Depends On:** #7 (GitHub integration for PR rollback)

- [ ] Git snapshots before each stage
- [ ] Auto-rollback on verification failure
- [ ] Confidence score tracking
- [ ] Safe rollback of merged PRs

---

## Corrected Priority Order

| Priority | Task | Reason |
|----------|------|--------|
| 🔴 P0 | Deterministic test infrastructure | **BLOCKING:** Can't validate fixes without it |
| 🔴 P0 | Validate retry loop with mocks | **CRITICAL:** Prove the loop actually works |
| 🟡 P1 | Observability & logging | **HIGH:** Debug issues before adding features |
| 🟢 P2 | Real code generation tests | **MEDIUM:** Validate with LLMs (controlled budget) |
| 🟢 P2 | Metadata persistence fixes | **MEDIUM:** Prevent corruption in multi-issue runs |
| 🟢 P2 | Prerequisites validation | **MEDIUM:** Ensure stability before big features |
| 🔵 P3 | GitHub integration | **LOW:** Requires stable foundation |
| 🔵 P3 | Concurrency | **LOW:** Requires metadata stability |
| 🔵 P3 | Rollback manager | **LOW:** Requires GitHub integration |

---

## What's Actually Next (Step-by-Step)

### **Step 1: Build Mock Plugins (1-2 hours)**
```typescript
// tests/mocks/failing-validator.ts
export class MockFailingValidator implements ToolPlugin {
  constructor(private findings: Finding[]) {}

  async execute(ctx: ToolContext): Promise<ToolResult> {
    return {
      success: false,
      validation: {
        validator: "mock-validator",
        passed: false,
        findings: this.findings,
        suggestions: ["Fix errors"]
      },
      metrics: { duration: 0 }
    };
  }
}
```

### **Step 2: Write First Retry Test (1 hour)**
```typescript
test("merged feedback reaches code generator", async () => {
  const verifyFindings = [{ severity: "error", message: "TS error" }];
  const reviewFindings = [{ severity: "error", message: "Missing tests" }];

  // Inject findings, run orchestrator, assert generator gets both
});
```

### **Step 3: Validate Console Output (30 min)**
```bash
# Should see:
🔄 Retry attempt 2 with feedback:
   1 error(s) from VERIFY stage
   1 error(s) from REVIEW stage
```

### **Step 4: Add Structured Logging (1-2 hours)**
```typescript
// Log retry attempts to .agent-loop/retries.jsonl
{"attempt": 2, "verifyErrors": 1, "reviewErrors": 1, "timestamp": "..."}
```

---

## Next Action

**Should I start with Step 1 (build mock plugins) or would you prefer a different approach?**

The key insight: We can't validate anything until we have deterministic tests. LLM-based validation will give false negatives/positives.
