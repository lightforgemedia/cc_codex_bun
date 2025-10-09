#!/usr/bin/env bun
/**
 * End-to-End Retry Loop Test with Real LLMs
 *
 * Tests the autonomous retry loop with actual Claude SDK and Codex CLI calls.
 * Validates:
 * - Full pipeline: ready → plan → implement → verify → review → integrate → done
 * - Retry loop with feedback merging
 * - Structured logging
 * - Cost tracking
 *
 * IMPORTANT: This makes real API calls! Set budget limits before running.
 */

import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { existsSync, unlinkSync } from "node:fs";

// Configuration
const TEST_CONFIG = {
  queuePath: ".agent-loop/e2e-test-queue.json",
  logPath: ".agent-loop/e2e-retry-events.jsonl",
  maxAttempts: 2, // Limit retries to control costs
  testIssue: {
    id: 9001,
    title: "Create simple retry utility function",
    body: `Create a TypeScript utility function that implements exponential backoff retry logic.

Requirements:
- Function signature: retry<T>(fn: () => Promise<T>, options?: RetryOptions): Promise<T>
- RetryOptions: { maxAttempts?: number, initialDelay?: number, maxDelay?: number }
- Exponential backoff with jitter
- Full TypeScript types
- Comprehensive tests using Bun test runner
- JSDoc documentation

File structure:
- examples/retry-utility/src/index.ts (implementation)
- examples/retry-utility/tests/index.test.ts (tests)
- examples/retry-utility/package.json
- examples/retry-utility/tsconfig.json
- examples/retry-utility/README.md

Acceptance criteria:
- Code compiles without errors
- All tests pass
- 100% test coverage on main function
- JSDoc comments on public API`,
    labels: ["enhancement", "utility", "e2e-test"],
    priority: 100
  }
};

/**
 * Main test orchestration
 */
async function main() {
  console.log("🧪 End-to-End Retry Loop Test");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  // Clean up previous test artifacts
  console.log("🧹 Cleaning up previous test runs...");
  if (existsSync(TEST_CONFIG.queuePath)) {
    unlinkSync(TEST_CONFIG.queuePath);
  }
  if (existsSync(TEST_CONFIG.logPath)) {
    unlinkSync(TEST_CONFIG.logPath);
  }
  console.log("   ✅ Cleanup complete\n");

  // Create orchestrator with real plugins
  console.log("🚀 Initializing orchestrator with real LLM plugins...");
  const orchestrator = new Orchestrator({
    queuePath: TEST_CONFIG.queuePath,
    continuous: false // Process once per start() call
  });

  const queue = orchestrator.getQueue();
  console.log("   ✅ Orchestrator ready\n");

  // Add test issue
  console.log("📝 Adding test issue:");
  console.log(`   ID: ${TEST_CONFIG.testIssue.id}`);
  console.log(`   Title: ${TEST_CONFIG.testIssue.title}`);
  console.log(`   Max attempts: ${TEST_CONFIG.maxAttempts}\n`);

  queue.addIssue({
    id: TEST_CONFIG.testIssue.id,
    title: TEST_CONFIG.testIssue.title,
    body: TEST_CONFIG.testIssue.body,
    state: "ready",
    priority: TEST_CONFIG.testIssue.priority,
    labels: TEST_CONFIG.testIssue.labels
  });

  queue.updateMetadata(TEST_CONFIG.testIssue.id, {
    maxAttempts: TEST_CONFIG.maxAttempts
  });

  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
  console.log("🏃 Starting autonomous pipeline...\n");
  console.log("⚠️  This will make real API calls to Claude SDK and Codex CLI");
  console.log("⚠️  Monitor costs at: https://console.anthropic.com/\n");

  // Track execution
  const startTime = Date.now();
  let iteration = 0;
  let currentState = "ready";

  // Run until done or failed
  while (currentState !== "done" && currentState !== "failed" && iteration < 20) {
    iteration++;
    console.log(`\n${"=".repeat(60)}`);
    console.log(`Iteration ${iteration} - Current state: ${currentState}`);
    console.log("=".repeat(60));

    try {
      await orchestrator.start();

      // Get updated state
      const issue = queue.getIssue(TEST_CONFIG.testIssue.id);
      if (!issue) {
        console.error("❌ Issue not found in queue!");
        break;
      }

      currentState = issue.state;

      console.log(`\n📊 Status after iteration ${iteration}:`);
      console.log(`   State: ${issue.state}`);
      console.log(`   Attempts: ${issue.metadata.attempts}/${issue.metadata.maxAttempts}`);

      if (issue.metadata.lastError) {
        console.log(`   Last error: ${issue.metadata.lastError}`);
      }

      // Check terminal states
      if (currentState === "done") {
        console.log("\n✅ Pipeline completed successfully!");
        break;
      }

      if (currentState === "failed") {
        console.log("\n❌ Pipeline failed after max attempts");
        break;
      }

      // Safety: pause between iterations to allow monitoring
      if (iteration > 1) {
        console.log("\n⏸️  Pausing 2s before next iteration...");
        await new Promise(resolve => setTimeout(resolve, 2000));
      }

    } catch (error) {
      console.error(`\n💥 Error in iteration ${iteration}:`, error);
      break;
    }
  }

  const duration = Date.now() - startTime;

  // Final report
  console.log("\n" + "━".repeat(60));
  console.log("📊 FINAL REPORT");
  console.log("━".repeat(60));

  const finalIssue = queue.getIssue(TEST_CONFIG.testIssue.id);
  if (finalIssue) {
    console.log(`\n🎯 Final State: ${finalIssue.state}`);
    console.log(`⏱️  Total Duration: ${(duration / 1000).toFixed(1)}s`);
    console.log(`🔄 Total Iterations: ${iteration}`);
    console.log(`🔁 Retry Attempts: ${finalIssue.metadata.attempts}/${finalIssue.metadata.maxAttempts}`);

    if (finalIssue.metadata.totalCost) {
      console.log(`💰 Total Cost: $${finalIssue.metadata.totalCost.toFixed(4)}`);
    }

    if (finalIssue.metadata.files) {
      console.log(`\n📄 Generated Files (${finalIssue.metadata.files.length}):`);
      finalIssue.metadata.files.forEach((file: string) => {
        console.log(`   - ${file}`);
      });
    }
  }

  // Show retry event summary
  if (existsSync(TEST_CONFIG.logPath)) {
    console.log("\n📝 Retry Events:");
    console.log("   Run: bash scripts/analyze-retry-logs.sh .agent-loop/e2e-retry-events.jsonl");
  }

  console.log("\n" + "━".repeat(60));
  console.log("✅ Test complete!");
  console.log("━".repeat(60));
}

// Run if executed directly
if (import.meta.main) {
  await main();
}
