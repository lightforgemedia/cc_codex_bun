#!/usr/bin/env bun
/**
 * Test script for EscalationGatePlugin
 *
 * Tests GitHub escalation with and without disabled flag
 */

import { EscalationGatePlugin } from "./packages/plugins/src/escalation-gate";
import type { ToolContext, ToolResult } from "./packages/core/src/types";

async function testEscalationGate() {
  console.log("Testing EscalationGatePlugin...\n");

  const issueNumber = parseInt(process.argv[2] || "0");
  if (issueNumber === 0) {
    console.error("Usage: bun test-escalation.ts <issue-number>");
    console.error("Example: bun test-escalation.ts 99");
    process.exit(1);
  }

  try {
    // Create plugin instance
    const plugin = new EscalationGatePlugin();

    console.log(`Plugin: ${plugin.name}`);
    console.log(`Type: ${plugin.type}`);
    console.log(`Estimated duration: ${plugin.estimateDuration()}ms`);
    console.log("");

    // Create test context with previous validation results (simulate failed validation)
    const ctx: ToolContext = {
      issueId: issueNumber,
      stage: "review",
      env: process.env as Record<string, string>,
      previousResults: [
        {
          success: false,
          validation: {
            validator: "visual-validation",
            passed: false,
            findings: [
              { severity: "error", message: "Margins too small: 10px < 36px" },
              { severity: "warning", message: "Font size may be too small for print" },
              { severity: "info", message: "Page dimensions OK" }
            ],
            suggestions: ["Increase margins to ≥36px"],
            escalate: false
          }
        },
        {
          success: false,
          validation: {
            validator: "devtools-dom",
            passed: false,
            findings: [
              { severity: "error", message: "puzzle-grid margins too small: min 10px < 36px" }
            ],
            suggestions: ["Adjust layout"],
            escalate: false
          }
        }
      ]
    };

    // Check if plugin is applicable
    const applicable = plugin.isApplicable(ctx);
    console.log(`Is applicable for stage "${ctx.stage}": ${applicable}`);

    if (!applicable) {
      console.error("❌ Plugin not applicable!");
      process.exit(1);
    }

    const escalationDisabled = process.env.GITHUB_ESCALATION_DISABLED === "true";
    console.log(`\nGitHub escalation: ${escalationDisabled ? "DISABLED" : "ENABLED"}`);
    console.log(`Target issue: #${issueNumber}`);
    console.log("");

    // Execute escalation
    const result = await plugin.execute(ctx);

    // Display results
    console.log("✅ Execution completed\n");
    console.log("=== RESULTS ===");
    console.log(`Success: ${result.success}`);
    console.log(`Duration: ${result.metrics?.duration}ms`);

    if (result.validation) {
      console.log(`\nValidator: ${result.validation.validator}`);
      console.log(`Passed: ${result.validation.passed}`);
      console.log(`Escalated: ${result.validation.escalate || false}`);

      if (result.validation.findings.length > 0) {
        console.log("\nFindings:");
        for (const finding of result.validation.findings) {
          console.log(`  [${finding.severity.toUpperCase()}] ${finding.message}`);
        }
      }

      if (result.validation.suggestions.length > 0) {
        console.log("\nSuggestions:");
        for (const suggestion of result.validation.suggestions) {
          console.log(`  - ${suggestion}`);
        }
      }
    }

    if (result.artifacts?.logs && result.artifacts.logs.length > 0) {
      console.log("\nComment URL:");
      console.log(`  ${result.artifacts.logs[0]}`);
    }

    console.log("\n✅ Test completed successfully!\n");

    if (!escalationDisabled && result.validation?.escalate) {
      console.log("💡 Verify the comment was posted:");
      console.log(`   gh issue view ${issueNumber} --comments`);
    }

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

testEscalationGate();
