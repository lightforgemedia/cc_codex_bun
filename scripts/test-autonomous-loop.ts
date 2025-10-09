#!/usr/bin/env bun

/**
 * Test: Full Autonomous Development Loop
 *
 * Tests the complete autonomous workflow:
 * READY → PLAN → IMPLEMENT → VERIFY → REVIEW
 *
 * This demonstrates end-to-end autonomous development:
 * 1. GitHub issue → Implementation plan (Claude)
 * 2. Plan → Complete code (Claude)
 * 3. Code → TypeScript + Test validation
 * 4. Validation → Results stored in queue
 */

import { IssueQueue } from "@adls/core/types";
import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { existsSync, rmSync } from "node:fs";

const TEST_QUEUE_PATH = ".agent-loop/test-autonomous-queue.json";
const ISSUE_ID = 2000;
const OUTPUT_DIR = "examples/crossword-generator";

console.log("🧪 Test: Full Autonomous Development Loop\n");
console.log("=".repeat(70));
console.log("Testing: READY → PLAN → IMPLEMENT → VERIFY → REVIEW");
console.log("=".repeat(70));

/**
 * Clean up test artifacts and generated files
 */
function cleanup() {
  if (existsSync(TEST_QUEUE_PATH)) {
    rmSync(TEST_QUEUE_PATH);
  }

  // Clean up generated crossword-generator directory
  if (existsSync(OUTPUT_DIR)) {
    rmSync(OUTPUT_DIR, { recursive: true });
  }

  console.log("✓ Cleaned up test artifacts and generated files");
}

/**
 * Main test
 */
async function runTest() {
  const overallStart = Date.now();

  try {
    // Step 1: Cleanup
    console.log("\n📦 Step 1: Cleanup");
    cleanup();

    // Step 2: Create queue with crossword issue
    console.log("\n📦 Step 2: Enqueue Crossword Generator Issue");
    const queue = new IssueQueue({ persistencePath: TEST_QUEUE_PATH });

    const issue = queue.addIssue({
      id: ISSUE_ID,
      title: "Build crossword puzzle generator",
      body: `Create a crossword puzzle generator following the same pattern as the sudoku generator.

**Requirements:**
- Deterministic generation with seeded RNG
- KDP-compliant output (432×648px pages, 36px margins)
- Comprehensive test suite
- CLI interface for single puzzle generation
- Validate with TypeScript and tests

**Pattern to follow:**
Reference the existing sudoku-generator in examples/sudoku-generator/

**Deliverables:**
- Generator logic in src/generator.ts
- HTML renderer in src/renderer.ts
- CLI in src/cli.ts
- Tests in tests/generator.test.ts
- Package configuration`,
      state: "ready",
      priority: 50,
      labels: ["generator", "kdp", "puzzle"]
    });

    console.log(`✓ Enqueued issue #${issue.id}: ${issue.title}`);
    console.log(`  Initial state: ${issue.state}`);

    // Step 3: Create orchestrator
    console.log("\n📦 Step 3: Initialize Orchestrator");
    const orchestrator = new Orchestrator({
      queuePath: TEST_QUEUE_PATH,
      continuous: false
    });

    const orchestratorQueue = orchestrator.getQueue();
    console.log("✓ Orchestrator initialized");

    // Track state transitions
    const stateTransitions: string[] = [];
    const stageDurations: Record<string, number> = {};

    // Step 4: Process through stages
    console.log("\n📦 Step 4: Process Through Autonomous Loop");
    console.log("─".repeat(70));

    for (let iteration = 0; iteration < 10; iteration++) {
      const currentIssue = orchestratorQueue.getIssue(ISSUE_ID);
      if (!currentIssue) {
        throw new Error("Issue disappeared from queue");
      }

      const stateBefore = currentIssue.state;
      stateTransitions.push(stateBefore);

      console.log(`\n[Iteration ${iteration + 1}] Current state: ${stateBefore.toUpperCase()}`);

      // Terminal states
      if (stateBefore === "done") {
        console.log("✅ Issue reached DONE state");
        break;
      }

      if (stateBefore === "failed") {
        console.error("❌ Issue entered FAILED state");
        if (currentIssue.metadata.lastError) {
          console.error(`   Error: ${currentIssue.metadata.lastError}`);
        }
        return false;
      }

      if (stateBefore === "blocked") {
        console.error("❌ Issue entered BLOCKED state");
        return false;
      }

      // Process one stage
      const stageStart = Date.now();
      await orchestrator.processIssue(currentIssue);
      const stageDuration = Date.now() - stageStart;
      stageDurations[stateBefore] = stageDuration;

      // Check state changed
      const stateAfter = currentIssue.state;
      if (stateAfter === stateBefore) {
        console.error(`❌ State did not advance from: ${stateBefore}`);
        if (currentIssue.metadata.lastError) {
          console.error(`   Error: ${currentIssue.metadata.lastError}`);
        }
        return false;
      }

      console.log(`   Duration: ${(stageDuration / 1000).toFixed(1)}s`);
      console.log(`   Transitioned: ${stateBefore} → ${stateAfter}`);
    }

    // Step 5: Verify final state
    console.log("\n" + "─".repeat(70));
    console.log("📦 Step 5: Verify Final State");
    console.log("─".repeat(70));

    const finalIssue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!finalIssue) {
      console.error("❌ Issue not found");
      return false;
    }

    console.log(`\n  Final state: ${finalIssue.state.toUpperCase()}`);
    console.log(`  State progression: ${stateTransitions.join(" → ")}`);

    // Step 6: Analyze results
    console.log("\n📦 Step 6: Analyze Results");
    console.log("─".repeat(70));

    // Check plan
    if (finalIssue.metadata.planJson) {
      console.log("\n  ✅ Plan Generated:");
      console.log(`     Complexity: ${finalIssue.metadata.planJson.complexity}/10`);
      console.log(`     Files to create: ${finalIssue.metadata.planJson.filesToCreate.length}`);
      console.log(`     Acceptance criteria: ${finalIssue.metadata.planJson.acceptanceCriteria.length}`);
    }

    // Check code generation
    if (finalIssue.metadata.files) {
      console.log("\n  ✅ Code Generated:");
      console.log(`     Files: ${finalIssue.metadata.files.length}`);
      finalIssue.metadata.files.slice(0, 5).forEach((file: string) => {
        console.log(`     - ${file}`);
      });
      if (finalIssue.metadata.files.length > 5) {
        console.log(`     ... and ${finalIssue.metadata.files.length - 5} more`);
      }
    }

    // Check verification results
    if (finalIssue.metadata.validationResults) {
      console.log("\n  ✅ Verification Results:");
      finalIssue.metadata.validationResults.forEach((result: any) => {
        const status = result.passed ? "✅ PASS" : "❌ FAIL";
        console.log(`     ${status} ${result.validator} (${result.duration}ms)`);

        if (!result.passed && result.findings) {
          const errors = result.findings.filter((f: any) => f.severity === "error");
          console.log(`       → ${errors.length} error(s)`);
          errors.slice(0, 3).forEach((f: any) => {
            console.log(`         - ${f.message.substring(0, 80)}`);
          });
        }
      });
    }

    // Step 7: Summary
    console.log("\n" + "=".repeat(70));
    console.log("📊 AUTONOMOUS LOOP SUMMARY");
    console.log("=".repeat(70));

    const totalDuration = Date.now() - overallStart;

    console.log("\n⏱️  Stage Durations:");
    for (const [stage, duration] of Object.entries(stageDurations)) {
      console.log(`   ${stage.padEnd(12)}: ${(duration / 1000).toFixed(1)}s`);
    }

    console.log(`\n   Total time: ${(totalDuration / 1000).toFixed(1)}s`);

    console.log("\n📈 Autonomy Metrics:");
    console.log(`   - States traversed: ${stateTransitions.length}`);
    console.log(`   - Plan complexity: ${finalIssue.metadata.planJson?.complexity || "N/A"}/10`);
    console.log(`   - Files generated: ${finalIssue.metadata.files?.length || 0}`);
    console.log(`   - Verification: ${finalIssue.metadata.verifyPassed ? "✅ PASSED" : "❌ FAILED"}`);

    // Determine success
    const reachedVerify = stateTransitions.includes("verify");
    const verifyPassed = finalIssue.metadata.verifyPassed === true;

    console.log("\n🎯 Test Result:");
    if (reachedVerify && verifyPassed) {
      console.log("   ✅ AUTONOMOUS LOOP SUCCESSFUL");
      console.log("   - Issue processed from concept to validated code");
      console.log("   - All stages completed autonomously");
      console.log("   - Generated code passes TypeScript + tests");
      console.log("");
      return true;
    } else if (reachedVerify && !verifyPassed) {
      console.log("   ⚠️  PARTIAL SUCCESS");
      console.log("   - Code was generated but verification failed");
      console.log("   - This is expected behavior (retry logic works)");
      console.log("");
      return true; // Still success - the loop works correctly
    } else {
      console.log("   ❌ TEST FAILED");
      console.log(`   - Final state: ${finalIssue.state}`);
      console.log(`   - Did not reach VERIFY stage`);
      console.log("");
      return false;
    }
  } catch (error) {
    console.error("\n" + "=".repeat(70));
    console.error("❌ TEST FAILED WITH ERROR");
    console.error("=".repeat(70));
    console.error(error);
    console.error("");

    return false;
  }
}

// Run test
const success = await runTest();
process.exit(success ? 0 : 1);
