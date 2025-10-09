#!/usr/bin/env bun

/**
 * End-to-End Test: Process Issue #20 through full lifecycle
 *
 * Tests the complete autonomous development loop:
 * READY → PLAN → IMPLEMENT → VERIFY → REVIEW → INTEGRATE → DONE
 */

import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { existsSync, rmSync } from "node:fs";

console.log("🧪 End-to-End Test: Issue #20 (Exponential Backoff Utility)\n");
console.log("This will test the full autonomous development loop:\n");
console.log("  1. READY → PLAN: Generate implementation plan");
console.log("  2. PLAN → IMPLEMENT: Generate TypeScript code");
console.log("  3. IMPLEMENT → VERIFY: Run TypeScript compilation + tests");
console.log("  4. VERIFY → REVIEW: Run Codex code quality review");
console.log("  5. REVIEW → INTEGRATE: Prepare PR");
console.log("  6. INTEGRATE → DONE: Complete\n");

// Clean up previous run artifacts
const queuePath = ".agent-loop/queue-state.json";
const artifactsDir = ".agent-loop/artifacts";
const checkpointsDir = ".agent-loop/checkpoints";

console.log("🧹 Cleaning up previous artifacts...");
if (existsSync(queuePath)) {
  rmSync(queuePath, { force: true });
  console.log("   Removed previous queue state");
}

// Create orchestrator
const orchestrator = new Orchestrator({
  queuePath,
  continuous: false  // Process once, then stop
});

console.log("\n📋 Adding issue #20 to queue...");

// Fetch issue details from GitHub
const issueData = await fetch("https://api.github.com/repos/lightforgemedia/cc_codex_bun/issues/20", {
  headers: {
    "Accept": "application/vnd.github.v3+json",
    "User-Agent": "ADLS-E2E-Test"
  }
}).then(r => r.json());

// Add issue to queue
orchestrator.getQueue().addIssue({
  id: 20,
  title: issueData.title,
  body: issueData.body || "",
  state: "ready",
  priority: 5,
  labels: []
});

console.log(`   ✅ Issue #20 added: "${issueData.title}"\n`);

// Show initial queue state
const stats = orchestrator.getQueue().getStats();
console.log("📊 Queue Statistics:");
console.log(`   Total issues: ${stats.total}`);
console.log(`   By state: ${JSON.stringify(stats.byState)}\n`);

console.log("=" .repeat(80));
console.log("Starting autonomous processing...\n");
console.log("=" .repeat(80));

const startTime = Date.now();

// Capture HEAD before test starts (for safe cleanup)
const { execSync: execSyncBefore } = await import("node:child_process");
const headBeforeTest = execSyncBefore("git rev-parse HEAD", { encoding: "utf-8" }).trim();

// Process through all stages
let currentStage = 0;
const stages = ["READY", "PLAN", "IMPLEMENT", "VERIFY", "REVIEW", "INTEGRATE"];

while (currentStage < stages.length) {
  const issue = orchestrator.getQueue().getNext();

  if (!issue) {
    console.log("\n⚠️  No more issues to process");
    break;
  }

  if (issue.state === "done") {
    console.log("\n✅ Issue completed!");
    break;
  }

  if (issue.state === "failed") {
    console.log("\n❌ Issue failed!");
    break;
  }

  console.log(`\n${"=".repeat(80)}`);
  console.log(`Stage ${currentStage + 1}/${stages.length}: ${issue.state.toUpperCase()}`);
  console.log(`${"=".repeat(80)}\n`);

  await orchestrator.processIssue(issue);

  currentStage++;

  // Safety limit
  if (currentStage > 20) {
    console.log("\n⚠️  Safety limit reached (20 iterations)");
    break;
  }
}

const endTime = Date.now();
const duration = ((endTime - startTime) / 1000).toFixed(1);

console.log("\n" + "=".repeat(80));
console.log("End-to-End Test Complete");
console.log("=".repeat(80));

// Final statistics
const finalStats = orchestrator.getQueue().getStats();
console.log("\n📊 Final Queue Statistics:");
console.log(`   Total issues: ${finalStats.total}`);
console.log(`   By state: ${JSON.stringify(finalStats.byState)}`);

const finalIssue = orchestrator.getQueue().getIssue(20);
if (finalIssue) {
  console.log(`\n📋 Issue #20 Final State:`);
  console.log(`   State: ${finalIssue.state}`);
  console.log(`   Attempts: ${finalIssue.metadata.attempts}/${finalIssue.metadata.maxAttempts}`);
  console.log(`   Priority: ${finalIssue.priority}`);

  if (finalIssue.metadata.planJson) {
    console.log(`   Plan complexity: ${finalIssue.metadata.planJson.complexity}/10`);
  }

  if (finalIssue.metadata.files) {
    console.log(`   Files generated: ${finalIssue.metadata.files.length}`);
  }

  if (finalIssue.metadata.validationResults) {
    console.log(`   Validators run: ${finalIssue.metadata.validationResults.length}`);
    const passed = finalIssue.metadata.validationResults.filter((r: any) => r.passed).length;
    console.log(`   Validators passed: ${passed}/${finalIssue.metadata.validationResults.length}`);
  }
}

console.log(`\n⏱️  Total duration: ${duration}s`);

// List artifacts
console.log(`\n📁 Artifacts generated:`);
if (existsSync(artifactsDir)) {
  const { readdirSync } = await import("node:fs");
  const artifacts = readdirSync(artifactsDir).filter(f => f.includes("20"));
  if (artifacts.length > 0) {
    artifacts.forEach(f => console.log(`   - ${artifactsDir}/${f}`));
  } else {
    console.log(`   (no artifacts found)`);
  }
}

// Check generated files
const projectPath = "examples/exponential-backoff";
if (existsSync(projectPath)) {
  console.log(`\n📦 Generated project files:`);
  const { execSync } = await import("node:child_process");
  try {
    const files = execSync(`find ${projectPath} -type f`, { encoding: "utf-8" })
      .trim()
      .split("\n");
    files.forEach(f => console.log(`   - ${f}`));
  } catch (err) {
    console.log(`   Error listing files: ${err}`);
  }
}

console.log("\n" + "=".repeat(80));

// Success/failure summary
if (finalIssue?.state === "done") {
  console.log("✅ SUCCESS: Issue processed end-to-end!");
  console.log("\nNext steps:");
  console.log("  1. Review generated code in examples/exponential-backoff/");
  console.log("  2. Check artifacts in .agent-loop/artifacts/");
  console.log("  3. Review validation reports");
  console.log("  4. Create PR if code looks good");
} else if (finalIssue?.state === "failed") {
  console.log("❌ FAILED: Issue did not complete successfully");
  console.log("\nDebug steps:");
  console.log("  1. Check .agent-loop/artifacts/ for error logs");
  console.log("  2. Review retry logs");
  console.log("  3. Check validation findings");
} else {
  console.log("⚠️  INCOMPLETE: Issue did not reach done/failed state");
  console.log(`\nCurrent state: ${finalIssue?.state || "unknown"}`);
}

// Clean up test commits to avoid polluting git history
console.log("\n🧹 Cleaning up test commits...");
try {
  const { execSync } = await import("node:child_process");

  // Get current HEAD
  const currentHead = execSync("git rev-parse HEAD", { encoding: "utf-8" }).trim();

  // Only clean up if HEAD moved from where we started
  if (currentHead !== headBeforeTest) {
    // Check if current HEAD is a checkpoint commit created by this test
    const commitMsg = execSync(`git log -1 --format=%s ${currentHead}`, { encoding: "utf-8" }).trim();

    if (commitMsg.includes("[ADLS Checkpoint]") && commitMsg.includes("Issue #20")) {
      console.log("   Found test checkpoint commits - resetting to pre-test state");

      // Reset to HEAD before test started
      execSync(`git reset --hard ${headBeforeTest}`, { stdio: "pipe" });
      console.log(`   ✅ Reset to ${headBeforeTest.substring(0, 8)}`);

      // Clean up any untracked files created during test
      try {
        execSync("git clean -fd", { stdio: "pipe" });
      } catch {
        // Ignore cleanup errors
      }
    } else {
      console.log("   ⚠️  HEAD moved but not to a test checkpoint - skipping cleanup for safety");
      console.log(`      Current: ${currentHead.substring(0, 8)} - ${commitMsg}`);
      console.log(`      Expected checkpoint for Issue #20`);
    }
  } else {
    console.log("   No commits created during test - nothing to clean");
  }
} catch (error) {
  console.log(`   ⚠️  Cleanup skipped: ${error instanceof Error ? error.message : String(error)}`);
}

console.log("\n");
