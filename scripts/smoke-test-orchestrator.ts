#!/usr/bin/env bun

/**
 * Smoke Test: Orchestrator State Transitions
 *
 * Tests:
 * 1. Enqueue a dummy issue
 * 2. Run orchestrator to process through all stages
 * 3. Verify state transitions (ready → plan → implement → verify → review → integrate → done)
 * 4. Verify persistence (queue state saved to disk)
 * 5. Verify metadata storage (plan stored in issue.metadata.plan)
 */

import { IssueQueue } from "@adls/core/types";
import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { existsSync, readFileSync, unlinkSync } from "node:fs";

const TEST_QUEUE_PATH = ".agent-loop/test-queue-state.json";
const ISSUE_ID = 999;

console.log("🧪 Smoke Test: Orchestrator State Transitions\n");
console.log("=".repeat(70));

/**
 * Clean up test artifacts
 */
function cleanup() {
  if (existsSync(TEST_QUEUE_PATH)) {
    unlinkSync(TEST_QUEUE_PATH);
    console.log("✓ Cleaned up test queue state");
  }
}

/**
 * Verify persistence file exists and contains expected data
 */
function verifyPersistence(): boolean {
  if (!existsSync(TEST_QUEUE_PATH)) {
    console.error("❌ Persistence file not found:", TEST_QUEUE_PATH);
    return false;
  }

  try {
    const data = JSON.parse(readFileSync(TEST_QUEUE_PATH, "utf-8"));

    if (!data.issues || !Array.isArray(data.issues)) {
      console.error("❌ Invalid persistence format");
      return false;
    }

    console.log("✓ Persistence file valid");
    return true;
  } catch (error) {
    console.error("❌ Failed to parse persistence file:", error);
    return false;
  }
}

/**
 * Main test
 */
async function runTest() {
  try {
    // Step 1: Clean up any existing test state
    console.log("\n📦 Step 1: Cleanup");
    cleanup();

    // Step 2: Create queue and add test issue
    console.log("\n📦 Step 2: Enqueue Test Issue");
    const queue = new IssueQueue({ persistencePath: TEST_QUEUE_PATH });

    const issue = queue.addIssue({
      id: ISSUE_ID,
      title: "Test: Build crossword generator",
      body: "Create a crossword puzzle generator similar to the sudoku generator",
      state: "ready",
      priority: 50,
      labels: ["test", "generator"]
    });

    console.log(`✓ Enqueued issue #${issue.id}: ${issue.title}`);
    console.log(`  Initial state: ${issue.state}`);
    console.log(`  Priority: ${issue.priority}`);

    // Step 3: Verify initial persistence
    console.log("\n📦 Step 3: Verify Initial Persistence");
    if (!verifyPersistence()) {
      throw new Error("Initial persistence verification failed");
    }

    const stats = queue.getStats();
    console.log(`  Queue stats: ${JSON.stringify(stats.byState)}`);

    // Step 4: Create orchestrator and process issue through all stages
    console.log("\n📦 Step 4: Process Issue Through Stages");
    const orchestrator = new Orchestrator({
      queuePath: TEST_QUEUE_PATH,
      continuous: false
    });

    // Use the orchestrator's queue instead of our own
    const orchestratorQueue = orchestrator.getQueue();

    const expectedStates: string[] = ["ready", "plan", "implement", "verify", "review", "integrate", "done"];
    const observedStates: string[] = [];

    // Process issue through all stages
    for (let i = 0; i < 10; i++) { // Max 10 iterations to prevent infinite loop
      // Get fresh issue from orchestrator's queue each iteration
      const currentIssue = orchestratorQueue.getIssue(ISSUE_ID);

      if (!currentIssue) {
        console.error("❌ Issue disappeared from queue");
        return false;
      }

      // Save state BEFORE processing (since currentIssue is a reference, it will be mutated)
      const stateBefore = currentIssue.state;
      observedStates.push(stateBefore);
      console.log(`\n  Iteration ${i + 1}: Current state = ${stateBefore}`);

      if (stateBefore === "done") {
        console.log("  ✓ Issue reached DONE state");
        break;
      }

      if (stateBefore === "failed" || stateBefore === "blocked") {
        console.error(`❌ Issue entered terminal state: ${stateBefore}`);
        return false;
      }

      // Process one stage (pass fresh issue)
      await orchestrator.processIssue(currentIssue);

      // Small delay to see output
      await new Promise(resolve => setTimeout(resolve, 100));

      // Verify state actually changed (currentIssue is a reference, so it's already updated)
      if (currentIssue.state === stateBefore) {
        console.error(`❌ State did not advance from: ${stateBefore}`);
        return false;
      }
    }

    // Step 5: Verify state progression
    console.log("\n📦 Step 5: Verify State Progression");
    console.log(`  Expected: ${expectedStates.join(" → ")}`);
    console.log(`  Observed: ${observedStates.join(" → ")}`);

    // Check if we hit all expected states
    for (const expected of expectedStates) {
      if (!observedStates.includes(expected)) {
        console.error(`❌ Missing state: ${expected}`);
        return false;
      }
    }

    console.log("  ✓ All states visited");

    // Step 6: Verify final state
    console.log("\n📦 Step 6: Verify Final State");
    const finalIssue = orchestratorQueue.getIssue(ISSUE_ID);

    if (!finalIssue) {
      console.error("❌ Issue not found");
      return false;
    }

    console.log(`  Final state: ${finalIssue.state}`);

    if (finalIssue.state !== "done") {
      console.error("❌ Final state should be 'done'");
      return false;
    }

    console.log("  ✓ Issue completed successfully");

    // Step 7: Verify metadata storage
    console.log("\n📦 Step 7: Verify Metadata Storage");

    if (!finalIssue.metadata.plan) {
      console.error("❌ Plan not stored in metadata");
      return false;
    }

    console.log(`  ✓ Plan stored (${finalIssue.metadata.plan.length} chars)`);
    console.log(`  ✓ Complexity: ${finalIssue.metadata.complexity}`);
    console.log(`  ✓ Files: ${finalIssue.metadata.files?.length || 0}`);
    console.log(`  ✓ Attempts: ${finalIssue.metadata.attempts}`);

    // Step 8: Verify final persistence
    console.log("\n📦 Step 8: Verify Final Persistence");
    if (!verifyPersistence()) {
      throw new Error("Final persistence verification failed");
    }

    // Step 9: Load queue from disk and verify
    console.log("\n📦 Step 9: Load Queue from Disk");
    const loadedQueue = new IssueQueue({ persistencePath: TEST_QUEUE_PATH });
    const loadedIssue = loadedQueue.getIssue(ISSUE_ID);

    if (!loadedIssue) {
      console.error("❌ Issue not found after reload");
      return false;
    }

    if (loadedIssue.state !== "done") {
      console.error("❌ Loaded issue state incorrect");
      return false;
    }

    console.log("  ✓ Queue loaded successfully");
    console.log("  ✓ Issue state persisted correctly");

    // Success!
    console.log("\n" + "=".repeat(70));
    console.log("✅ ALL TESTS PASSED\n");

    // Final cleanup
    console.log("📦 Cleanup");
    cleanup();

    return true;
  } catch (error) {
    console.error("\n" + "=".repeat(70));
    console.error("❌ TEST FAILED");
    console.error(error);
    console.error("");

    // Cleanup on failure
    cleanup();

    return false;
  }
}

// Run test
const success = await runTest();
process.exit(success ? 0 : 1);
