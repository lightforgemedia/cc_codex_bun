#!/usr/bin/env bun

/**
 * Test: PlannerPlugin Integration
 *
 * Tests:
 * 1. Enqueue a realistic GitHub issue
 * 2. Run orchestrator through READY → PLAN stages
 * 3. Verify plan generation with real Claude AI
 * 4. Inspect plan quality and structure
 * 5. Verify artifacts saved correctly
 */

import { IssueQueue } from "@adls/core/types";
import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { existsSync, readFileSync, unlinkSync, rmSync } from "node:fs";

const TEST_QUEUE_PATH = ".agent-loop/test-planner-queue.json";
const ARTIFACTS_DIR = ".agent-loop/artifacts";
const ISSUE_ID = 1000;

console.log("🧪 Test: PlannerPlugin Integration\n");
console.log("=".repeat(70));

/**
 * Clean up test artifacts
 */
function cleanup() {
  if (existsSync(TEST_QUEUE_PATH)) {
    unlinkSync(TEST_QUEUE_PATH);
  }

  // Clean up artifact file for this issue
  const artifactPath = `${ARTIFACTS_DIR}/issue-${ISSUE_ID}-plan.json`;
  if (existsSync(artifactPath)) {
    unlinkSync(artifactPath);
  }

  console.log("✓ Cleaned up test artifacts");
}

/**
 * Display plan artifact
 */
function displayPlanArtifact(): boolean {
  const artifactPath = `${ARTIFACTS_DIR}/issue-${ISSUE_ID}-plan.json`;

  if (!existsSync(artifactPath)) {
    console.error(`❌ Artifact not found: ${artifactPath}`);
    return false;
  }

  try {
    const artifact = JSON.parse(readFileSync(artifactPath, "utf-8"));

    console.log("\n📄 Plan Artifact:");
    console.log("  ================");
    console.log(`  Issue ID: ${artifact.issueId}`);
    console.log(`  Title: ${artifact.issueTitle}`);
    console.log(`  Model: ${artifact.model}`);
    console.log(`  Generated: ${artifact.generatedAt}`);
    console.log("");
    console.log("  Plan Summary:");
    console.log(`    ${artifact.plan.summary}`);
    console.log("");
    console.log(`  Steps (${artifact.plan.steps.length}):`);
    artifact.plan.steps.forEach((step: string, i: number) => {
      console.log(`    ${i + 1}. ${step}`);
    });
    console.log("");
    console.log(`  Files to Create (${artifact.plan.filesToCreate.length}):`);
    if (artifact.plan.filesToCreate.length > 0) {
      artifact.plan.filesToCreate.forEach((file: string) => {
        console.log(`    - ${file}`);
      });
    } else {
      console.log("    (none)");
    }
    console.log("");
    console.log(`  Files to Modify (${artifact.plan.filesToModify.length}):`);
    if (artifact.plan.filesToModify.length > 0) {
      artifact.plan.filesToModify.forEach((file: string) => {
        console.log(`    - ${file}`);
      });
    } else {
      console.log("    (none)");
    }
    console.log("");
    console.log(`  Acceptance Criteria (${artifact.plan.acceptanceCriteria.length}):`);
    artifact.plan.acceptanceCriteria.forEach((criterion: string) => {
      console.log(`    - ${criterion}`);
    });
    console.log("");
    console.log(`  Complexity: ${artifact.plan.complexity}/10`);
    console.log(`  Estimated Time: ${artifact.plan.estimatedTime || "N/A"} minutes`);
    console.log("");

    if (artifact.plan.testStrategy) {
      console.log(`  Test Strategy:`);
      console.log(`    ${artifact.plan.testStrategy}`);
      console.log("");
    }

    if (artifact.plan.similarPatterns && artifact.plan.similarPatterns.length > 0) {
      console.log(`  Similar Patterns:`);
      artifact.plan.similarPatterns.forEach((pattern: string) => {
        console.log(`    - ${pattern}`);
      });
      console.log("");
    }

    console.log(`  Raw Response Length: ${artifact.rawResponse.length} chars`);
    console.log("");

    return true;
  } catch (error) {
    console.error(`❌ Failed to parse artifact: ${error}`);
    return false;
  }
}

/**
 * Main test
 */
async function runTest() {
  try {
    // Step 1: Cleanup
    console.log("\n📦 Step 1: Cleanup");
    cleanup();

    // Step 2: Create queue with realistic issue
    console.log("\n📦 Step 2: Enqueue Test Issue");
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
    console.log(`  State: ${issue.state}`);
    console.log(`  Priority: ${issue.priority}`);

    // Step 3: Create orchestrator
    console.log("\n📦 Step 3: Initialize Orchestrator");
    const orchestrator = new Orchestrator({
      queuePath: TEST_QUEUE_PATH,
      continuous: false
    });

    const orchestratorQueue = orchestrator.getQueue();
    console.log("✓ Orchestrator initialized");

    // Step 4: Process READY stage
    console.log("\n📦 Step 4: Process READY Stage");
    let currentIssue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!currentIssue) throw new Error("Issue not found");

    console.log(`  Current state: ${currentIssue.state}`);
    await orchestrator.processIssue(currentIssue);

    currentIssue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!currentIssue) throw new Error("Issue not found after READY");

    console.log(`  New state: ${currentIssue.state}`);

    if (currentIssue.state !== "plan") {
      throw new Error(`Expected state 'plan', got '${currentIssue.state}'`);
    }

    console.log("✓ READY → PLAN transition successful");

    // Step 5: Process PLAN stage (this calls real Claude AI)
    console.log("\n📦 Step 5: Process PLAN Stage (calling Claude AI...)");
    console.log("  ⏳ This may take 10-20 seconds...\n");

    const startTime = Date.now();
    await orchestrator.processIssue(currentIssue);
    const duration = Date.now() - startTime;

    currentIssue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!currentIssue) throw new Error("Issue not found after PLAN");

    console.log(`\n  Duration: ${(duration / 1000).toFixed(1)}s`);
    console.log(`  New state: ${currentIssue.state}`);

    if (currentIssue.state === "plan") {
      // Plan stage failed, check error
      console.error(`❌ Plan generation failed`);
      if (currentIssue.metadata.lastError) {
        console.error(`  Error: ${currentIssue.metadata.lastError}`);
      }
      return false;
    }

    if (currentIssue.state !== "implement") {
      throw new Error(`Expected state 'implement', got '${currentIssue.state}'`);
    }

    console.log("✓ PLAN → IMPLEMENT transition successful");

    // Step 6: Verify metadata
    console.log("\n📦 Step 6: Verify Plan Metadata");

    if (!currentIssue.metadata.plan) {
      console.error("❌ No plan in metadata");
      return false;
    }

    console.log(`  ✓ Plan stored in metadata (${currentIssue.metadata.plan.length} chars)`);
    console.log(`  ✓ Complexity: ${currentIssue.metadata.complexity}/10`);
    console.log(`  ✓ Estimated time: ${currentIssue.metadata.estimatedTime || "N/A"} minutes`);
    console.log(`  ✓ Files to create: ${currentIssue.metadata.filesToCreate?.length || 0}`);
    console.log(`  ✓ Files to modify: ${currentIssue.metadata.filesToModify?.length || 0}`);
    console.log(`  ✓ Acceptance criteria: ${currentIssue.metadata.acceptanceCriteria?.length || 0}`);

    // Step 7: Display artifact
    console.log("\n📦 Step 7: Inspect Plan Artifact");
    if (!displayPlanArtifact()) {
      return false;
    }

    // Step 8: Validate plan quality
    console.log("\n📦 Step 8: Validate Plan Quality");

    const metadata = currentIssue.metadata;

    // Check required fields
    if (!metadata.filesToCreate || metadata.filesToCreate.length === 0) {
      console.warn("⚠️  Warning: No files to create (might be a bug fix)");
    } else {
      console.log(`  ✓ ${metadata.filesToCreate.length} files planned for creation`);
    }

    if (!metadata.acceptanceCriteria || metadata.acceptanceCriteria.length === 0) {
      console.error("❌ No acceptance criteria defined");
      return false;
    } else {
      console.log(`  ✓ ${metadata.acceptanceCriteria.length} acceptance criteria defined`);
    }

    if (!metadata.complexity || metadata.complexity < 1 || metadata.complexity > 10) {
      console.error("❌ Invalid complexity score");
      return false;
    } else {
      console.log(`  ✓ Complexity score valid: ${metadata.complexity}/10`);
    }

    // Success!
    console.log("\n" + "=".repeat(70));
    console.log("✅ ALL TESTS PASSED\n");

    console.log("📊 Summary:");
    console.log(`  - Issue processed: READY → PLAN → IMPLEMENT`);
    console.log(`  - Plan generation time: ${(duration / 1000).toFixed(1)}s`);
    console.log(`  - Plan complexity: ${metadata.complexity}/10`);
    console.log(`  - Files to create: ${metadata.filesToCreate?.length || 0}`);
    console.log(`  - Acceptance criteria: ${metadata.acceptanceCriteria?.length || 0}`);
    console.log(`  - Artifact saved: ${ARTIFACTS_DIR}/issue-${ISSUE_ID}-plan.json`);
    console.log("");

    // Keep artifacts for inspection
    console.log("💡 Artifacts preserved for inspection:");
    console.log(`  - Queue state: ${TEST_QUEUE_PATH}`);
    console.log(`  - Plan artifact: ${ARTIFACTS_DIR}/issue-${ISSUE_ID}-plan.json`);
    console.log("");

    return true;
  } catch (error) {
    console.error("\n" + "=".repeat(70));
    console.error("❌ TEST FAILED");
    console.error(error);
    console.error("");

    return false;
  }
}

// Run test
const success = await runTest();
process.exit(success ? 0 : 1);
