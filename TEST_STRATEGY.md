# Retry Loop Test Strategy

## Problem
Testing retry loops with real LLM calls is non-deterministic and expensive. We need predictable, fast validation.

## Solution: Synthetic Findings Injection

### Approach 1: Mock Plugin with Synthetic Findings

Create test-only plugins that return deterministic failures:

```typescript
// tests/fixtures/failing-validator.ts
export class FailingTypeScriptPlugin implements ToolPlugin {
  name = "failing-typescript";
  type: "validator" = "validator";

  async execute(ctx: ToolContext): Promise<ToolResult> {
    return {
      success: false,
      validation: {
        validator: "typescript-compiler",
        passed: false,
        findings: [
          {
            severity: "error",
            message: "src/index.ts:5:10 - TS2304: Cannot find name 'x'.",
            file: "src/index.ts"
          }
        ],
        suggestions: ["Fix type error in src/index.ts"]
      },
      metrics: { duration: 100 }
    };
  }
}

// Similar for review failures
export class FailingCodeReviewPlugin implements ToolPlugin {
  name = "failing-review";
  type: "validator" = "validator";

  async execute(ctx: ToolContext): Promise<ToolResult> {
    return {
      success: false,
      validation: {
        validator: "codex-review",
        passed: false,
        findings: [
          {
            severity: "error",
            message: "Missing test coverage for retry logic",
            file: "src/retry.ts"
          },
          {
            severity: "warning",
            message: "No JSDoc comments on public API",
            file: "src/retry.ts"
          }
        ],
        suggestions: ["Add tests", "Add documentation"]
      },
      metrics: { duration: 200 }
    };
  }
}
```

### Approach 2: Orchestrator with Injected Findings

```typescript
// tests/retry-loop-validation.test.ts
import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { IssueQueue } from "@adls/core/types";

test("retry loop merges verify and review findings", async () => {
  // Create orchestrator with mocked plugins
  const orchestrator = new Orchestrator({
    queuePath: ".agent-loop/test-queue.json"
  });

  const queue = orchestrator.getQueue();

  // Create test issue
  queue.addIssue({
    id: 99999,
    title: "Test retry loop",
    body: "Test issue for retry validation",
    state: "implement",
    priority: 100,
    labels: ["test"],
    metadata: {
      attempts: 1,
      maxAttempts: 3,
      planJson: { /* ... */ },
      // Inject synthetic findings
      verifyFindings: [
        { severity: "error", message: "TypeScript error" }
      ],
      reviewFindings: [
        { severity: "error", message: "Missing tests" },
        { severity: "warning", message: "No docs" }
      ]
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  // Spy on code generator to verify it receives merged feedback
  const codexSpy = jest.spyOn(orchestrator.codeGeneratorPlugin, "execute");

  await orchestrator.start();

  // Assert generator received BOTH verify and review findings
  const callContext = codexSpy.mock.calls[0][0];
  const previousErrors = callContext.config.previousErrors;

  expect(previousErrors).toHaveLength(3); // 1 verify + 2 review
  expect(previousErrors).toContainEqual({ severity: "error", message: "TypeScript error" });
  expect(previousErrors).toContainEqual({ severity: "error", message: "Missing tests" });
  expect(previousErrors).toContainEqual({ severity: "warning", message: "No docs" });
});
```

### Approach 3: Integration Test with Pre-Generated Broken Code

```typescript
// tests/fixtures/broken-code/
//   - src/index.ts (with TypeScript error: undefined variable 'x')
//   - tests/index.test.ts (with failing assertion)
//   - package.json, tsconfig.json

test("verify stage detects broken code and stores findings", async () => {
  const orchestrator = new Orchestrator();
  const queue = orchestrator.getQueue();

  queue.addIssue({
    id: 88888,
    title: "Broken code fixture",
    state: "verify",
    metadata: {
      attempts: 0,
      maxAttempts: 3,
      files: [
        "tests/fixtures/broken-code/src/index.ts",
        "tests/fixtures/broken-code/tests/index.test.ts"
      ]
    },
    // ...
  });

  await orchestrator.start();

  const issue = queue.getIssue(88888);

  // Should have transitioned to implement with findings
  expect(issue.state).toBe("implement");
  expect(issue.metadata.verifyFindings).toHaveLength(2); // TS error + test failure
  expect(issue.metadata.attempts).toBe(1);
});
```

## Test Coverage Plan

### Phase 1: Unit Tests (Mocked Plugins)
- ✅ Verify findings stored correctly
- ✅ Review findings stored correctly
- ✅ Both findings merged before implement retry
- ✅ State transitions correct (verify fail → implement, review fail → implement)
- ✅ Max attempts respected

### Phase 2: Integration Tests (Pre-generated Fixtures)
- Broken TypeScript code triggers verify failure
- Failing tests trigger verify failure
- Incomplete code triggers review failure
- Combined scenario: fix verify → fail review → retry with both

### Phase 3: E2E Tests (Real LLM with Deterministic Seeds)
- Only run on CI with cost limits
- Validate actual code improvement on retry
- Measure retry success rate

## Implementation Priority

1. **Now:** Unit tests with mocked plugins (fast, deterministic)
2. **Next:** Integration tests with broken fixtures (realistic, still fast)
3. **Later:** E2E tests with real LLMs (slow, expensive, only for release validation)

## Prerequisites Before Testing

- [x] Merge verifyFindings + reviewFindings in handleImplement
- [x] Wire repoRoot to CodexReviewPlugin
- [x] IssueMetadata includes all finding fields
- [ ] Create mock plugins for testing
- [ ] Create broken code fixtures
- [ ] Set up test harness infrastructure

---

*This strategy ensures deterministic, fast tests without relying on LLM behavior.*
