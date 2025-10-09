#!/usr/bin/env bun
/**
 * Test script for VisualValidationPlugin
 *
 * Tests dual vision validation with Claude + Codex on the word search fixture
 */

import { VisualValidationPlugin } from "./packages/plugins/src/visual-validation";
import type { ToolContext } from "./packages/core/src/types";

async function testVisualValidation() {
  console.log("Testing VisualValidationPlugin...\n");

  try {
    // Create plugin instance
    const plugin = new VisualValidationPlugin();

    console.log(`Plugin: ${plugin.name}`);
    console.log(`Type: ${plugin.type}`);
    console.log(`Estimated duration: ${plugin.estimateDuration()}ms`);
    console.log("");

    // Create test context
    const ctx: ToolContext = {
      issueId: 1,
      stage: "verify",
      env: process.env as Record<string, string>,
      config: {
        pageFile: "examples/wordsearch/page.html"
      }
    };

    // Check if plugin is applicable
    const applicable = plugin.isApplicable(ctx);
    console.log(`Is applicable for stage "${ctx.stage}": ${applicable}`);

    if (!applicable) {
      console.error("❌ Plugin not applicable!");
      process.exit(1);
    }

    console.log("\nExecuting plugin...");
    const codexDisabled = process.env.CODEX_CLI_DISABLED === "true";
    console.log(`Codex enabled: ${!codexDisabled}`);
    console.log("");

    // Execute validation
    const result = await plugin.execute(ctx);

    // Display results
    console.log("✅ Execution completed\n");
    console.log("=== RESULTS ===");
    console.log(`Success: ${result.success}`);
    console.log(`Duration: ${result.metrics?.duration}ms`);

    if (result.validation) {
      console.log(`\nValidator: ${result.validation.validator}`);
      console.log(`Passed: ${result.validation.passed}`);
      console.log(`Escalate: ${result.validation.escalate || false}`);

      if (result.validation.findings.length > 0) {
        console.log("\nFindings:");
        for (const finding of result.validation.findings) {
          console.log(`  [${finding.severity.toUpperCase()}] ${finding.message}`);
        }
      } else {
        console.log("\nNo findings - validation passed!");
      }

      if (result.validation.suggestions.length > 0) {
        console.log("\nSuggestions:");
        for (const suggestion of result.validation.suggestions) {
          console.log(`  - ${suggestion}`);
        }
      }
    }

    console.log("\n=== FULL RESULT ===");
    console.log(JSON.stringify(result, null, 2));

    console.log("\n✅ Test completed successfully!\n");

  } catch (error) {
    console.error("\n❌ Test failed!");
    console.error("Error:", error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack) {
      console.error("\nStack trace:");
      console.error(error.stack);
    }
    process.exit(1);
  }
}

testVisualValidation();
