#!/usr/bin/env bun
/**
 * Test script for retry loop functionality
 *
 * Creates a test issue and runs it through the orchestrator
 * to verify retry logic works correctly
 */

import { Orchestrator } from "../apps/agent-loop/src/orchestrator";

async function main() {
  console.log("🧪 Testing Retry Loop Functionality\n");
  console.log("This test will:");
  console.log("1. Create a test issue requesting a simple TypeScript utility");
  console.log("2. Run orchestrator through: ready → plan → implement → verify");
  console.log("3. If verification fails, watch it retry from implement");
  console.log("");

  // Create orchestrator
  const orchestrator = new Orchestrator({
    queuePath: ".agent-loop/test-retry-queue.json",
    continuous: false // Process once per run
  });

  const queue = orchestrator.getQueue();

  // Check if test issue already exists
  const existingIssue = queue.getIssue(9999);

  if (!existingIssue) {
    // Create test issue
    console.log("📝 Creating test issue #9999...\n");

    queue.addIssue({
      id: 9999,
      title: "Create a simple TypeScript retry utility",
      body: `Create a TypeScript retry utility with the following requirements:

## Requirements

1. Create \`examples/simple-retry/src/retry.ts\` with:
   - A \`retry<T>\` function that retries async operations
   - Exponential backoff support
   - Max attempts configuration
   - Proper TypeScript types

2. Create \`examples/simple-retry/src/index.ts\` with:
   - Re-export the retry function

3. Create \`examples/simple-retry/tests/retry.test.ts\` with:
   - At least 3 test cases
   - Test success, failure, and retry scenarios

4. Create \`examples/simple-retry/package.json\` with:
   - Proper dependencies
   - Test script using Bun

5. Create \`examples/simple-retry/tsconfig.json\` with:
   - Strict TypeScript config

## Acceptance Criteria

- [ ] All TypeScript files compile without errors
- [ ] All tests pass
- [ ] Code follows TypeScript best practices`,
      state: "ready",
      priority: 100,
      labels: ["test", "retry-loop"],
      metadata: {
        attempts: 0,
        maxAttempts: 3
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    console.log("✅ Test issue #9999 created\n");
  } else {
    console.log(`📋 Test issue #9999 already exists (state: ${existingIssue.state})\n`);
  }

  // Show queue stats
  const stats = orchestrator.getStats();
  console.log("📊 Queue Statistics:");
  console.log(`   Total issues: ${stats.queue.total}`);
  console.log(`   By state: ${JSON.stringify(stats.queue.byState)}`);
  console.log("");

  // Process the issue through all stages
  console.log("🚀 Starting orchestrator loop...\n");

  let iterations = 0;
  const maxIterations = 20; // Safety limit

  while (iterations < maxIterations) {
    const issue = queue.getIssue(9999);

    if (!issue) {
      console.log("\n⚠️  Issue #9999 not found");
      break;
    }

    // Check if in terminal state
    if (issue.state === "done" || issue.state === "failed") {
      console.log(`\n✅ Issue reached terminal state: ${issue.state}`);
      break;
    }

    // Process one stage
    iterations++;
    console.log(`\n--- Iteration ${iterations} ---`);
    await orchestrator.start();

    // Small delay between iterations
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  if (iterations >= maxIterations) {
    console.log("\n⚠️  Reached max iterations limit");
  }

  // Show final stats
  const finalStats = orchestrator.getStats();
  console.log("\n📊 Final Queue Statistics:");
  console.log(`   Total issues: ${finalStats.queue.total}`);
  console.log(`   By state: ${JSON.stringify(finalStats.queue.byState)}`);

  const finalIssue = queue.getIssue(9999);
  if (finalIssue) {
    console.log("\n📋 Issue #9999 Final State:");
    console.log(`   State: ${finalIssue.state}`);
    console.log(`   Attempts: ${finalIssue.metadata.attempts}/${finalIssue.metadata.maxAttempts}`);
    if (finalIssue.metadata.lastError) {
      console.log(`   Last Error: ${finalIssue.metadata.lastError}`);
    }
    if (finalIssue.metadata.files) {
      console.log(`   Files Generated: ${finalIssue.metadata.files.length}`);
    }
    if (finalIssue.metadata.verifyFindings) {
      const errors = finalIssue.metadata.verifyFindings.filter((f: any) => f.severity === "error").length;
      console.log(`   Verify Findings: ${errors} error(s), ${finalIssue.metadata.verifyFindings.length} total`);
    }
  }

  console.log(`\n✅ Test completed in ${iterations} iterations`);
}

main().catch(error => {
  console.error("❌ Test failed:", error);
  process.exit(1);
});
