#!/usr/bin/env bun

/**
 * Test PR Creation - Verify createPullRequest() works
 *
 * This script tests Phase 1 of PR automation by creating a PR for Issue #20
 */

import { Orchestrator } from "../apps/agent-loop/src/orchestrator";

console.log("🧪 Testing PR Creation (Phase 1)\n");

// Create orchestrator
const orchestrator = new Orchestrator({
  queuePath: ".agent-loop/queue-state.json",
  continuous: false
});

// Simulate an issue in the INTEGRATE stage with all necessary metadata
const testIssue = {
  id: 20,
  title: "Create a simple utility: exponential backoff retry helper",
  body: `Create a reusable utility function for exponential backoff retry logic.

## Requirements
- Function signature: \`retryWithBackoff<T>(fn: () => Promise<T>, options?: RetryOptions): Promise<T>\`
- Default options: maxRetries=3, initialDelay=100ms, maxDelay=10000ms, multiplier=2
- Exponential backoff: delay doubles each retry (capped at maxDelay)
- Test coverage: success case, failure exhaustion, partial failures, option overrides`,
  state: "integrate" as const,
  priority: 5,
  labels: ["enhancement"],
  metadata: {
    attempts: 0,
    maxAttempts: 3,
    planJson: {
      summary: "Exponential backoff retry utility with TypeScript types and comprehensive tests",
      complexity: 4,
      estimatedTime: "30 minutes",
      filesToCreate: [
        "examples/exponential-backoff/package.json",
        "examples/exponential-backoff/tsconfig.json",
        "examples/exponential-backoff/src/retry.ts",
        "examples/exponential-backoff/src/retry.test.ts",
        "examples/exponential-backoff/README.md"
      ],
      filesToModify: [],
      acceptanceCriteria: [
        "Function signature: retryWithBackoff<T>(...)",
        "Default options configured",
        "Exponential backoff implemented",
        "Test coverage comprehensive"
      ]
    },
    files: [
      "examples/exponential-backoff/package.json",
      "examples/exponential-backoff/tsconfig.json",
      "examples/exponential-backoff/src/retry.ts",
      "examples/exponential-backoff/src/retry.test.ts",
      "examples/exponential-backoff/README.md"
    ],
    generator: "codex",
    codeGenerationSummary: "Implemented deterministic exponential-backoff retry utility with strict TypeScript config, comprehensive Bun tests, and usage documentation",
    validationResults: [
      {
        validator: "typescript-compiler",
        passed: true,
        findings: [],
        duration: 150
      },
      {
        validator: "test-runner",
        passed: true,
        findings: [
          {
            severity: "info",
            message: "7 tests passed (7 total)"
          }
        ],
        duration: 12
      },
      {
        validator: "codex-review",
        passed: true,
        findings: [],
        duration: 5000
      }
    ],
    verifyPassed: true,
    reviewPassed: true
  }
};

console.log("📋 Test Issue:");
console.log(`   ID: #${testIssue.id}`);
console.log(`   Title: ${testIssue.title}`);
console.log(`   State: ${testIssue.state}`);
console.log(`   Files: ${testIssue.metadata.files.length}`);
console.log("");

console.log("🔄 Processing INTEGRATE stage...\n");

try {
  // Process the issue through INTEGRATE stage
  await orchestrator.processIssue(testIssue);

  // Get updated issue to see results
  const updatedIssue = orchestrator.getQueue().getIssue(testIssue.id);

  console.log("\n" + "=".repeat(80));
  console.log("Test Results");
  console.log("=".repeat(80));

  if (updatedIssue) {
    console.log(`\n✅ Final State: ${updatedIssue.state}`);

    if (updatedIssue.metadata.prUrl) {
      console.log(`\n🎉 SUCCESS! PR Created:`);
      console.log(`   URL: ${updatedIssue.metadata.prUrl}`);
      console.log(`   Number: #${updatedIssue.metadata.prNumber}`);
      console.log(`   Title: ${updatedIssue.metadata.prTitle}`);
      console.log("");
      console.log("Next steps:");
      console.log("   1. Review the PR on GitHub");
      console.log("   2. Check that all files are included");
      console.log("   3. Verify PR description is formatted correctly");
      console.log("   4. Test Phase 2 (validation & safety gates)");
    } else {
      console.log(`\n❌ FAILED: No PR URL in metadata`);
      console.log(`   Error: ${updatedIssue.metadata.lastError || "Unknown error"}`);
    }
  } else {
    console.log("\n⚠️  Could not retrieve updated issue");
  }
} catch (error) {
  console.error("\n💥 Test failed with error:");
  console.error(error);
  process.exit(1);
}

console.log("");
