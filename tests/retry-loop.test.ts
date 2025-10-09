/**
 * Retry Loop Validation Tests
 *
 * Tests the autonomous retry loop with deterministic mocks.
 * Validates:
 * - Feedback merging (verify + review findings)
 * - State transitions
 * - Queue persistence (attempts, findings)
 */

import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { MockCodeGenerator } from "./mocks/mock-code-generator";
import { MockPlanner } from "./mocks/mock-planner";
import {
  createMockTypeScriptValidator,
  createMockTestValidator,
  createMockCodeReviewer,
  createMockPassingValidator
} from "./mocks/mock-failing-validator";
import type { Finding } from "@adls/core/types";
import { unlinkSync, existsSync } from "node:fs";

describe("Retry Loop Validation", () => {
  const testQueuePath = ".agent-loop/test-retry-queue.json";

  // Clean up test queue between tests
  beforeEach(() => {
    if (existsSync(testQueuePath)) {
      unlinkSync(testQueuePath);
    }
  });

  afterEach(() => {
    if (existsSync(testQueuePath)) {
      unlinkSync(testQueuePath);
    }
  });

  test("verify failures trigger retry with verifyFindings", async () => {
    // Arrange: Create mocks
    const mockPlanner = new MockPlanner();
    const mockGenerator = new MockCodeGenerator();

    // TypeScript validator that fails
    const tsFindings: Finding[] = [
      { severity: "error", message: "TS2304: Cannot find name 'x'" }
    ];
    const mockTSValidator = createMockTypeScriptValidator(tsFindings);
    const mockTestValidator = createMockPassingValidator("test-runner");

    const orchestrator = new Orchestrator({
      queuePath: testQueuePath,
      plugins: {
        planner: mockPlanner,
        codeGenerator: mockGenerator,
        typescriptCompiler: mockTSValidator,
        testRunner: mockTestValidator,
        codexReviewer: createMockPassingValidator("codex-review")
      }
    });

    const queue = orchestrator.getQueue();

    // Add test issue starting at VERIFY stage with pre-existing files
    queue.addIssue({
      id: 1001,
      title: "Test verify retry",
      body: "Test issue",
      state: "verify",
      priority: 100,
      labels: ["test"]
    });

    // Update metadata separately (addIssue overwrites metadata)
    queue.updateMetadata(1001, {
      planJson: mockPlanner.getPlan(),
      files: ["examples/test/src/index.ts"]
    });

    // Act: Run orchestrator (VERIFY stage fails)
    await orchestrator.start();

    // Assert: Check state transition and persistence
    const issue = queue.getIssue(1001);

    expect(issue).toBeDefined();
    expect(issue!.state).toBe("implement"); // Should transition back to implement
    expect(issue!.metadata.attempts).toBe(1); // Attempt incremented
    expect(issue!.metadata.verifyFindings).toBeDefined();
    expect(issue!.metadata.verifyFindings).toHaveLength(1);
    expect(issue!.metadata.verifyFindings![0].message).toContain("Cannot find name");

    // Run again to trigger retry with feedback
    await orchestrator.start();

    // Assert: Code generator received verifyFindings
    expect(mockGenerator.capturedPreviousErrors).toHaveLength(1);
    expect(mockGenerator.capturedPreviousErrors[0].message).toContain("Cannot find name");
    expect(mockGenerator.capturedAttemptNumber).toBe(1);
  });

  test("review failures trigger retry with reviewFindings", async () => {
    // Arrange: Create mocks
    const mockPlanner = new MockPlanner();
    const mockGenerator = new MockCodeGenerator();

    // Review validator that fails
    const reviewFindings: Finding[] = [
      { severity: "error", message: "Missing test coverage for main function" },
      { severity: "warning", message: "No JSDoc comments on public API" }
    ];
    const mockReviewer = createMockCodeReviewer(reviewFindings);

    const orchestrator = new Orchestrator({
      queuePath: testQueuePath,
      plugins: {
        planner: mockPlanner,
        codeGenerator: mockGenerator,
        typescriptCompiler: createMockPassingValidator("typescript-compiler"),
        testRunner: createMockPassingValidator("test-runner"),
        codexReviewer: mockReviewer
      }
    });

    const queue = orchestrator.getQueue();

    // Add test issue starting at REVIEW stage
    queue.addIssue({
      id: 1002,
      title: "Test review retry",
      body: "Test issue",
      state: "review",
      priority: 100,
      labels: ["test"]
    });

    queue.updateMetadata(1002, {
      planJson: mockPlanner.getPlan(),
      files: ["examples/test/src/index.ts"],
      verifyPassed: true
    });

    // Act: Run orchestrator (REVIEW stage fails)
    await orchestrator.start();

    // Assert: Check state transition and persistence
    const issue = queue.getIssue(1002);

    expect(issue).toBeDefined();
    expect(issue!.state).toBe("implement"); // Should transition back to implement
    expect(issue!.metadata.attempts).toBe(1);
    expect(issue!.metadata.reviewFindings).toBeDefined();
    expect(issue!.metadata.reviewFindings).toHaveLength(2);

    // Run again to trigger retry
    await orchestrator.start();

    // Assert: Code generator received reviewFindings
    expect(mockGenerator.capturedPreviousErrors).toHaveLength(2);
    expect(mockGenerator.capturedPreviousErrors.some(e => e.message.includes("test coverage"))).toBe(true);
    expect(mockGenerator.capturedPreviousErrors.some(e => e.message.includes("JSDoc"))).toBe(true);
  });

  test("sequential failures merge BOTH verify AND review findings", async () => {
    // Arrange: Create mocks
    const mockPlanner = new MockPlanner();
    const mockGenerator = new MockCodeGenerator();

    // VERIFY findings
    const verifyFindings: Finding[] = [
      { severity: "error", message: "TS2304: Cannot find name 'x'" }
    ];

    // REVIEW findings
    const reviewFindings: Finding[] = [
      { severity: "error", message: "Missing test coverage" }
    ];

    const orchestrator = new Orchestrator({
      queuePath: testQueuePath,
      plugins: {
        planner: mockPlanner,
        codeGenerator: mockGenerator,
        typescriptCompiler: createMockPassingValidator("typescript-compiler"),
        testRunner: createMockPassingValidator("test-runner"),
        codexReviewer: createMockCodeReviewer(reviewFindings)
      }
    });

    const queue = orchestrator.getQueue();

    // Add issue with BOTH verifyFindings and reviewFindings (from previous attempt)
    queue.addIssue({
      id: 1003,
      title: "Test merged feedback",
      body: "Test issue",
      state: "review",
      priority: 100,
      labels: ["test"]
    });

    queue.updateMetadata(1003, {
      planJson: mockPlanner.getPlan(),
      files: ["examples/test/src/index.ts"],
      verifyFindings,
      verifyPassed: true
    });

    // Manually increment attempts (simulating previous failure)
    queue.incrementAttempts(1003);

    // Act: Run orchestrator (REVIEW fails, adds reviewFindings)
    await orchestrator.start();

    const issue = queue.getIssue(1003);

    expect(issue!.state).toBe("implement");
    expect(issue!.metadata.attempts).toBe(2);
    expect(issue!.metadata.reviewFindings).toBeDefined();

    // Run again - should receive BOTH findings
    await orchestrator.start();

    // Assert: Code generator received BOTH verify and review findings merged
    expect(mockGenerator.capturedPreviousErrors).toHaveLength(2);
    expect(mockGenerator.capturedPreviousErrors.some(e => e.message.includes("Cannot find name"))).toBe(true);
    expect(mockGenerator.capturedPreviousErrors.some(e => e.message.includes("test coverage"))).toBe(true);
    expect(mockGenerator.capturedAttemptNumber).toBe(2);
  });

  test("max attempts escalates to failed state", async () => {
    // Arrange: Always-failing validator
    const mockPlanner = new MockPlanner();
    const mockGenerator = new MockCodeGenerator();

    const alwaysFailValidator = createMockTypeScriptValidator([
      { severity: "error", message: "Persistent error" }
    ]);

    const orchestrator = new Orchestrator({
      queuePath: testQueuePath,
      plugins: {
        planner: mockPlanner,
        codeGenerator: mockGenerator,
        typescriptCompiler: alwaysFailValidator,
        testRunner: createMockPassingValidator("test-runner"),
        codexReviewer: createMockPassingValidator("codex-review")
      }
    });

    const queue = orchestrator.getQueue();

    queue.addIssue({
      id: 1004,
      title: "Test max attempts",
      body: "Test issue",
      state: "verify",
      priority: 100,
      labels: ["test"]
    });

    queue.updateMetadata(1004, {
      planJson: mockPlanner.getPlan(),
      files: ["examples/test/src/index.ts"]
    });

    // Simulate 2 previous attempts
    queue.incrementAttempts(1004);
    queue.incrementAttempts(1004);

    // Act: Run orchestrator (will fail and hit max attempts)
    await orchestrator.start();

    // Assert: Should be marked as failed
    const issue = queue.getIssue(1004);

    expect(issue).toBeDefined();
    expect(issue!.state).toBe("failed");
    expect(issue!.metadata.attempts).toBe(3);
    expect(issue!.metadata.lastError).toContain("Max attempts");
  });

  test("queue persistence survives across orchestrator restarts", async () => {
    // Arrange: First orchestrator instance
    const mockPlanner1 = new MockPlanner();
    const mockGenerator1 = new MockCodeGenerator();

    const orchestrator1 = new Orchestrator({
      queuePath: testQueuePath,
      plugins: {
        planner: mockPlanner1,
        codeGenerator: mockGenerator1,
        typescriptCompiler: createMockTypeScriptValidator([
          { severity: "error", message: "Error from first run" }
        ]),
        testRunner: createMockPassingValidator("test-runner"),
        codexReviewer: createMockPassingValidator("codex-review")
      }
    });

    const queue1 = orchestrator1.getQueue();

    queue1.addIssue({
      id: 1005,
      title: "Test persistence",
      body: "Test issue",
      state: "verify",
      priority: 100,
      labels: ["test"]
    });

    queue1.updateMetadata(1005, {
      planJson: mockPlanner1.getPlan(),
      files: ["examples/test/src/index.ts"]
    });

    // Act: Run first orchestrator (fails verify, stores findings)
    await orchestrator1.start();

    // Create NEW orchestrator instance (simulates restart)
    const mockPlanner2 = new MockPlanner();
    const mockGenerator2 = new MockCodeGenerator();

    const orchestrator2 = new Orchestrator({
      queuePath: testQueuePath, // Same queue path - should load persisted state
      plugins: {
        planner: mockPlanner2,
        codeGenerator: mockGenerator2,
        typescriptCompiler: createMockPassingValidator("typescript-compiler"),
        testRunner: createMockPassingValidator("test-runner"),
        codexReviewer: createMockPassingValidator("codex-review")
      }
    });

    const queue2 = orchestrator2.getQueue();
    const persistedIssue = queue2.getIssue(1005);

    // Assert: State persisted correctly
    expect(persistedIssue).toBeDefined();
    expect(persistedIssue!.state).toBe("implement"); // Transitioned by first orchestrator
    expect(persistedIssue!.metadata.attempts).toBe(1);
    expect(persistedIssue!.metadata.verifyFindings).toBeDefined();
    expect(persistedIssue!.metadata.verifyFindings![0].message).toContain("Error from first run");

    // Run second orchestrator
    await orchestrator2.start();

    // Assert: Persisted findings were passed to generator
    expect(mockGenerator2.capturedPreviousErrors).toHaveLength(1);
    expect(mockGenerator2.capturedPreviousErrors[0].message).toContain("Error from first run");
  });
});
