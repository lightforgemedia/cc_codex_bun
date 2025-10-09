#!/usr/bin/env bun

/**
 * Test: CodeGeneratorPlugin Integration
 *
 * Tests:
 * 1. Load the plan from previous test (issue #1000 - crossword generator)
 * 2. Run orchestrator through PLAN → IMPLEMENT stages
 * 3. Verify code files are generated
 * 4. Inspect generated code quality
 */

import { IssueQueue } from "@adls/core/types";
import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import { existsSync, readFileSync, rmSync } from "node:fs";

const TEST_QUEUE_PATH = ".agent-loop/test-code-gen-queue.json";
const ARTIFACTS_DIR = ".agent-loop/artifacts";
const ISSUE_ID = 1001;
const OUTPUT_DIR = "examples/crossword-generator";

console.log("🧪 Test: CodeGeneratorPlugin Integration\n");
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
 * Verify generated files exist
 */
function verifyGeneratedFiles(expectedFiles: string[]): boolean {
  console.log("\n📦 Verifying Generated Files:");

  let allExist = true;
  for (const file of expectedFiles) {
    const exists = existsSync(file);
    if (exists) {
      const content = readFileSync(file, "utf-8");
      console.log(`  ✓ ${file} (${content.length} chars)`);

      // Check for placeholders/TODOs
      if (content.includes("TODO") || content.includes("implement this")) {
        console.warn(`    ⚠️  Contains TODO/placeholder content`);
      }
    } else {
      console.error(`  ❌ ${file} NOT FOUND`);
      allExist = false;
    }
  }

  return allExist;
}

/**
 * Display code generation artifact
 */
function displayCodeArtifact(): boolean {
  const artifactPath = `${ARTIFACTS_DIR}/issue-${ISSUE_ID}-code.json`;

  if (!existsSync(artifactPath)) {
    console.error(`❌ Artifact not found: ${artifactPath}`);
    return false;
  }

  try {
    const artifact = JSON.parse(readFileSync(artifactPath, "utf-8"));

    console.log("\n📄 Code Generation Artifact:");
    console.log("  ========================");
    console.log(`  Issue ID: ${artifact.issueId}`);
    console.log(`  Title: ${artifact.issueTitle}`);
    console.log(`  Model: ${artifact.model}`);
    console.log(`  Generated: ${artifact.generatedAt}`);
    console.log("");
    console.log("  Summary:");
    console.log(`    ${artifact.codeResult.summary}`);
    console.log("");

    if (artifact.codeResult.notes && artifact.codeResult.notes.length > 0) {
      console.log("  Notes:");
      artifact.codeResult.notes.forEach((note: string) => {
        console.log(`    - ${note}`);
      });
      console.log("");
    }

    console.log(`  Files Generated (${artifact.codeResult.files.length}):`);
    artifact.codeResult.files.forEach((file: any) => {
      console.log(`    - ${file.path} (${file.contentLength} chars)`);
      console.log(`      Preview: ${file.preview.substring(0, 80).replace(/\n/g, " ")}...`);
    });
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

    // Step 3: Create orchestrator
    console.log("\n📦 Step 3: Initialize Orchestrator");
    const orchestrator = new Orchestrator({
      queuePath: TEST_QUEUE_PATH,
      continuous: false
    });

    const orchestratorQueue = orchestrator.getQueue();
    console.log("✓ Orchestrator initialized");

    // Step 4: Process READY → PLAN
    console.log("\n📦 Step 4: Process READY → PLAN");
    let currentIssue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!currentIssue) throw new Error("Issue not found");

    await orchestrator.processIssue(currentIssue); // READY → PLAN

    currentIssue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!currentIssue || currentIssue.state !== "plan") {
      throw new Error(`Expected state 'plan', got '${currentIssue?.state}'`);
    }

    console.log(`✓ Transitioned to: ${currentIssue.state}`);

    // Step 5: Process PLAN stage
    console.log("\n📦 Step 5: Process PLAN Stage (calling Claude AI...)");
    console.log("  ⏳ This may take 10-20 seconds...\n");

    const planStartTime = Date.now();
    await orchestrator.processIssue(currentIssue); // PLAN → IMPLEMENT
    const planDuration = Date.now() - planStartTime;

    currentIssue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!currentIssue) throw new Error("Issue not found after PLAN");

    console.log(`\n  Duration: ${(planDuration / 1000).toFixed(1)}s`);
    console.log(`  New state: ${currentIssue.state}`);

    if (currentIssue.state !== "implement") {
      throw new Error(`Expected state 'implement', got '${currentIssue.state}'`);
    }

    if (!currentIssue.metadata.planJson) {
      throw new Error("No planJson in metadata after PLAN stage");
    }

    console.log("✓ PLAN → IMPLEMENT transition successful");
    console.log(`  Plan complexity: ${currentIssue.metadata.planJson.complexity}/10`);
    console.log(`  Files to create: ${currentIssue.metadata.planJson.filesToCreate.length}`);

    // Step 6: Process IMPLEMENT stage (this generates code!)
    console.log("\n📦 Step 6: Process IMPLEMENT Stage (calling Claude AI...)");
    console.log("  ⏳ This may take 30-60 seconds...\n");

    const implStartTime = Date.now();
    await orchestrator.processIssue(currentIssue); // IMPLEMENT → VERIFY
    const implDuration = Date.now() - implStartTime;

    currentIssue = orchestratorQueue.getIssue(ISSUE_ID);
    if (!currentIssue) throw new Error("Issue not found after IMPLEMENT");

    console.log(`\n  Duration: ${(implDuration / 1000).toFixed(1)}s`);
    console.log(`  New state: ${currentIssue.state}`);

    if (currentIssue.state === "implement") {
      // Implementation failed, check error
      console.error(`❌ Code generation failed`);
      if (currentIssue.metadata.lastError) {
        console.error(`  Error: ${currentIssue.metadata.lastError}`);
      }
      return false;
    }

    if (currentIssue.state !== "verify") {
      throw new Error(`Expected state 'verify', got '${currentIssue.state}'`);
    }

    console.log("✓ IMPLEMENT → VERIFY transition successful");

    // Step 7: Verify files were generated
    console.log("\n📦 Step 7: Verify Generated Files");

    const expectedFiles = currentIssue.metadata.planJson.filesToCreate;

    if (!verifyGeneratedFiles(expectedFiles)) {
      console.error("❌ Not all expected files were generated");
      return false;
    }

    console.log("\n✓ All expected files generated");

    // Step 8: Display artifact
    console.log("\n📦 Step 8: Inspect Code Generation Artifact");
    if (!displayCodeArtifact()) {
      return false;
    }

    // Step 9: Quick code quality check
    console.log("\n📦 Step 9: Code Quality Check");

    const generatorPath = `${OUTPUT_DIR}/src/generator.ts`;
    if (existsSync(generatorPath)) {
      const generatorContent = readFileSync(generatorPath, "utf-8");

      const hasSeededRandom = generatorContent.includes("SeededRandom");
      const hasTypescript = generatorContent.includes("export");
      const hasComments = generatorContent.includes("/**");

      console.log(`  ✓ Contains SeededRandom: ${hasSeededRandom ? "Yes" : "No"}`);
      console.log(`  ✓ Has TypeScript exports: ${hasTypescript ? "Yes" : "No"}`);
      console.log(`  ✓ Has JSDoc comments: ${hasComments ? "Yes" : "No"}`);

      if (!hasSeededRandom) {
        console.warn("  ⚠️  Generator may not be deterministic (no SeededRandom found)");
      }
    }

    // Success!
    console.log("\n" + "=".repeat(70));
    console.log("✅ ALL TESTS PASSED\n");

    console.log("📊 Summary:");
    console.log(`  - Issue processed: READY → PLAN → IMPLEMENT → VERIFY`);
    console.log(`  - Plan generation time: ${(planDuration / 1000).toFixed(1)}s`);
    console.log(`  - Code generation time: ${(implDuration / 1000).toFixed(1)}s`);
    console.log(`  - Total time: ${((planDuration + implDuration) / 1000).toFixed(1)}s`);
    console.log(`  - Files generated: ${expectedFiles.length}`);
    console.log(`  - Output directory: ${OUTPUT_DIR}/`);
    console.log("");

    console.log("💡 Generated files preserved for inspection:");
    expectedFiles.forEach((file: string) => {
      console.log(`  - ${file}`);
    });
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
