#!/usr/bin/env bun

/**
 * Test: Codex Integration
 *
 * Quick test to verify Codex code generation is wired correctly
 * Tests: READY → PLAN → IMPLEMENT (with Codex)
 */

import { IssueQueue } from "@adls/core/types";
import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { existsSync, rmSync } from "node:fs";

const TEST_QUEUE_PATH = ".agent-loop/test-codex-queue.json";
const ISSUE_ID = 3000;
const OUTPUT_DIR = "examples/crossword-generator";

console.log("🧪 Test: Codex Integration\n");
console.log("=".repeat(70));

/**
 * Clean up
 */
function cleanup() {
  if (existsSync(TEST_QUEUE_PATH)) rmSync(TEST_QUEUE_PATH);
  if (existsSync(OUTPUT_DIR)) rmSync(OUTPUT_DIR, { recursive: true });
  console.log("✓ Cleaned up");
}

async function runTest() {
  const startTime = Date.now();

  try {
    cleanup();

    console.log("\n📦 Step 1: Enqueue Issue");
    const queue = new IssueQueue({ persistencePath: TEST_QUEUE_PATH });

    queue.addIssue({
      id: ISSUE_ID,
      title: "Build crossword puzzle generator",
      body: `Create a crossword puzzle generator following the sudoku-generator pattern.

**Requirements:**
- Deterministic generation with seeded RNG
- KDP-compliant output (432×648px pages, 36px margins)
- Comprehensive test suite
- CLI interface

**Pattern:** examples/sudoku-generator`,
      state: "ready",
      priority: 50,
      labels: ["generator"]
    });

    console.log(`✓ Enqueued issue #${ISSUE_ID}`);

    console.log("\n📦 Step 2: Initialize Orchestrator with Codex");
    const orchestrator = new Orchestrator({
      queuePath: TEST_QUEUE_PATH,
      continuous: false
    });
    const orchestratorQueue = orchestrator.getQueue();
    console.log("✓ Orchestrator initialized (using CodexCodeGeneratorPlugin)");

    // READY → PLAN
    console.log("\n📦 Step 3: READY → PLAN");
    let issue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!issue) throw new Error("Issue not found");

    await orchestrator.processIssue(issue); // ready → plan
    issue = orchestratorQueue.getIssue(ISSUE_ID);
    if (issue?.state !== "plan") throw new Error(`Expected 'plan', got '${issue?.state}'`);
    console.log("✓ Transitioned to PLAN");

    // PLAN (Claude generates plan)
    console.log("\n📦 Step 4: Execute PLAN (Claude)");
    console.log("⏳ Calling Claude AI...\n");

    const planStart = Date.now();
    await orchestrator.processIssue(issue); // plan → implement
    const planDuration = Date.now() - planStart;

    issue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!issue) throw new Error("Issue not found after PLAN");

    console.log(`\n✓ Plan generated in ${(planDuration / 1000).toFixed(1)}s`);
    console.log(`  Complexity: ${issue.metadata.planJson?.complexity || "N/A"}/10`);
    console.log(`  Files to create: ${issue.metadata.planJson?.filesToCreate?.length || 0}`);

    if (issue.state !== "implement") {
      throw new Error(`Expected 'implement', got '${issue.state}'`);
    }

    // IMPLEMENT (Codex generates code)
    console.log("\n📦 Step 5: Execute IMPLEMENT (Codex)");
    console.log("⏳ Calling Codex CLI (this may take 60-120s)...\n");

    const implStart = Date.now();
    await orchestrator.processIssue(issue); // implement → verify
    const implDuration = Date.now() - implStart;

    issue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!issue) throw new Error("Issue not found after IMPLEMENT");

    console.log(`\n✓ Code generated in ${(implDuration / 1000).toFixed(1)}s`);
    console.log(`  Files: ${issue.metadata.files?.length || 0}`);
    console.log(`  Generator: ${issue.metadata.generator || "unknown"}`);

    if (issue.state === "implement") {
      console.error("❌ IMPLEMENT stage failed");
      console.error(`  Error: ${issue.metadata.lastError}`);
      return false;
    }

    if (issue.state !== "verify") {
      throw new Error(`Expected 'verify', got '${issue.state}'`);
    }

    // Verify files exist
    console.log("\n📦 Step 6: Verify Generated Files");
    const expectedFiles = issue.metadata.planJson?.filesToCreate || [];
    let foundFiles = 0;

    for (const file of expectedFiles.slice(0, 5)) {
      if (existsSync(file)) {
        console.log(`  ✓ ${file}`);
        foundFiles++;
      } else {
        console.log(`  ❌ ${file} NOT FOUND`);
      }
    }

    if (foundFiles === 0) {
      console.error("❌ No files were generated");
      return false;
    }

    const totalDuration = Date.now() - startTime;

    console.log("\n" + "=".repeat(70));
    console.log("✅ CODEX INTEGRATION TEST PASSED\n");
    console.log("📊 Summary:");
    console.log(`  - Total time: ${(totalDuration / 1000).toFixed(1)}s`);
    console.log(`  - Plan time: ${(planDuration / 1000).toFixed(1)}s (Claude)`);
    console.log(`  - Code gen time: ${(implDuration / 1000).toFixed(1)}s (Codex)`);
    console.log(`  - Files generated: ${issue.metadata.files?.length || 0}`);
    console.log(`  - Generator: ${issue.metadata.generator || "unknown"}`);
    console.log("");
    console.log("💡 Codex delegation is working!");
    console.log("   - Claude handles planning");
    console.log("   - Codex handles code generation");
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

const success = await runTest();
process.exit(success ? 0 : 1);
