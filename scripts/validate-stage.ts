#!/usr/bin/env bun
/**
 * Stage-by-Stage Validation Script
 *
 * Tests individual orchestrator stages with real LLMs before running full pipeline.
 * Useful for:
 * - Validating Claude SDK integration
 * - Validating Codex CLI integration
 * - Testing cost per stage
 * - Debugging specific stage failures
 */

import { PlannerPlugin, CodexCodeGeneratorPlugin, CodexReviewPlugin } from "@adls/plugins";
import type { ToolContext } from "@adls/core/types";

const TEST_ISSUE = {
  id: 9000,
  title: "Create simple retry utility function",
  body: `Create a TypeScript utility function that implements exponential backoff retry logic.

Requirements:
- Function signature: retry<T>(fn: () => Promise<T>, options?: RetryOptions): Promise<T>
- RetryOptions: { maxAttempts?: number, initialDelay?: number, maxDelay?: number }
- Exponential backoff with jitter
- Full TypeScript types
- Comprehensive tests

File: examples/retry-utility/src/index.ts`
};

/**
 * Test the PLAN stage with Claude SDK
 */
async function testPlanStage() {
  console.log("\n🧠 Testing PLAN stage (Claude SDK)...");
  console.log("━".repeat(60));

  const planner = new PlannerPlugin({
    saveArtifacts: true,
    artifactsDir: ".agent-loop/validation-artifacts"
  });

  const ctx: ToolContext = {
    issueId: TEST_ISSUE.id,
    stage: "plan",
    env: {},
    config: {
      issueTitle: TEST_ISSUE.title,
      issueBody: TEST_ISSUE.body
    }
  };

  console.log("📤 Sending request to Claude SDK...");
  const startTime = Date.now();

  try {
    const result = await planner.execute(ctx);
    const duration = Date.now() - startTime;

    if (result.success) {
      const plan = result.output as any;
      console.log(`✅ Plan generated successfully (${duration}ms)`);
      console.log(`\n📋 Plan Summary:`);
      console.log(`   Summary: ${plan.summary}`);
      console.log(`   Steps: ${plan.steps?.length || 0}`);
      console.log(`   Files to create: ${plan.filesToCreate?.length || 0}`);
      console.log(`   Complexity: ${plan.complexity}/10`);

      if (plan.filesToCreate) {
        console.log(`\n📄 Files to create:`);
        plan.filesToCreate.forEach((file: string) => console.log(`   - ${file}`));
      }

      return { success: true, plan, duration };
    } else {
      console.log(`❌ Plan generation failed`);
      console.log(`   Error: ${result.output.error}`);
      return { success: false, error: result.output.error, duration };
    }
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`💥 Exception during planning (${duration}ms):`, error);
    return { success: false, error: String(error), duration };
  }
}

/**
 * Test the IMPLEMENT stage with Codex CLI
 */
async function testImplementStage(planJson: any) {
  console.log("\n💻 Testing IMPLEMENT stage (Codex CLI)...");
  console.log("━".repeat(60));

  const generator = new CodexCodeGeneratorPlugin({
    saveArtifacts: true,
    artifactsDir: ".agent-loop/validation-artifacts",
    repoRoot: process.cwd()
  });

  const ctx: ToolContext = {
    issueId: TEST_ISSUE.id,
    stage: "implement",
    env: {},
    config: {
      issueTitle: TEST_ISSUE.title,
      issueBody: TEST_ISSUE.body,
      planJson,
      previousErrors: [], // No errors on first attempt
      attemptNumber: 0
    }
  };

  console.log("📤 Sending request to Codex CLI...");
  const startTime = Date.now();

  try {
    const result = await generator.execute(ctx);
    const duration = Date.now() - startTime;

    if (result.success) {
      const output = result.output as any;
      console.log(`✅ Code generated successfully (${duration}ms)`);
      console.log(`\n📄 Generated Files:`);
      console.log(`   Count: ${output.files?.length || 0}`);
      console.log(`   Summary: ${output.summary}`);

      if (output.files) {
        output.files.forEach((file: string) => console.log(`   - ${file}`));
      }

      return { success: true, output, duration };
    } else {
      console.log(`❌ Code generation failed`);
      console.log(`   Error: ${result.output.error}`);
      return { success: false, error: result.output.error, duration };
    }
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`💥 Exception during code generation (${duration}ms):`, error);
    return { success: false, error: String(error), duration };
  }
}

/**
 * Test the REVIEW stage with Codex CLI
 */
async function testReviewStage(files: string[], planJson: any) {
  console.log("\n👀 Testing REVIEW stage (Codex CLI)...");
  console.log("━".repeat(60));

  const reviewer = new CodexReviewPlugin({
    saveArtifacts: true,
    artifactsDir: ".agent-loop/validation-artifacts",
    repoRoot: process.cwd()
  });

  const ctx: ToolContext = {
    issueId: TEST_ISSUE.id,
    stage: "review",
    env: {},
    config: {
      projectPath: "examples/retry-utility",
      planJson,
      files
    }
  };

  console.log("📤 Sending request to Codex CLI...");
  const startTime = Date.now();

  try {
    const result = await reviewer.execute(ctx);
    const duration = Date.now() - startTime;

    if (result.success) {
      console.log(`✅ Review passed (${duration}ms)`);
      return { success: true, duration };
    } else {
      const findings = result.validation?.findings || [];
      console.log(`⚠️  Review found issues (${duration}ms)`);
      console.log(`   Findings: ${findings.length}`);

      findings.forEach((finding: any) => {
        console.log(`   - [${finding.severity}] ${finding.message}`);
      });

      return { success: false, findings, duration };
    }
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`💥 Exception during review (${duration}ms):`, error);
    return { success: false, error: String(error), duration };
  }
}

/**
 * Main validation flow
 */
async function main() {
  const args = process.argv.slice(2);
  const stage = args[0] || "all";

  console.log("🧪 Stage-by-Stage Validation");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`Mode: ${stage === "all" ? "All stages" : `${stage} stage only`}`);
  console.log("\n⚠️  This makes real API calls to Claude SDK and Codex CLI\n");

  const results: any = {
    plan: null,
    implement: null,
    review: null
  };

  // Test PLAN stage
  if (stage === "all" || stage === "plan") {
    results.plan = await testPlanStage();

    if (!results.plan.success) {
      console.log("\n❌ Plan stage failed, stopping validation");
      return;
    }

    if (stage === "plan") {
      printSummary(results);
      return;
    }
  }

  // Test IMPLEMENT stage
  if (stage === "all" || stage === "implement") {
    if (!results.plan) {
      console.log("❌ Need plan from previous stage. Run with 'plan' first.");
      return;
    }

    results.implement = await testImplementStage(results.plan.plan);

    if (!results.implement.success) {
      console.log("\n❌ Implement stage failed, stopping validation");
      printSummary(results);
      return;
    }

    if (stage === "implement") {
      printSummary(results);
      return;
    }
  }

  // Test REVIEW stage
  if (stage === "all" || stage === "review") {
    if (!results.implement) {
      console.log("❌ Need files from implement stage. Run with 'implement' first.");
      return;
    }

    results.review = await testReviewStage(
      results.implement.output.files,
      results.plan.plan
    );
  }

  printSummary(results);
}

/**
 * Print summary of all stage results
 */
function printSummary(results: any) {
  console.log("\n" + "━".repeat(60));
  console.log("📊 VALIDATION SUMMARY");
  console.log("━".repeat(60));

  let totalDuration = 0;

  if (results.plan) {
    console.log(`\n🧠 PLAN: ${results.plan.success ? "✅ Success" : "❌ Failed"}`);
    console.log(`   Duration: ${results.plan.duration}ms`);
    totalDuration += results.plan.duration;
  }

  if (results.implement) {
    console.log(`\n💻 IMPLEMENT: ${results.implement.success ? "✅ Success" : "❌ Failed"}`);
    console.log(`   Duration: ${results.implement.duration}ms`);
    totalDuration += results.implement.duration;
  }

  if (results.review) {
    console.log(`\n👀 REVIEW: ${results.review.success ? "✅ Success" : "⚠️  Issues found"}`);
    console.log(`   Duration: ${results.review.duration}ms`);
    totalDuration += results.review.duration;
  }

  console.log(`\n⏱️  Total Duration: ${(totalDuration / 1000).toFixed(1)}s`);
  console.log("━".repeat(60));
}

// Run if executed directly
if (import.meta.main) {
  await main();
}
