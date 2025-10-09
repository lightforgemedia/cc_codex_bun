#!/usr/bin/env bun
/**
 * Test DevToolsInspectorPlugin with invalid margins fixture
 */

import { DevToolsInspectorPlugin } from "./packages/plugins/src/devtools-inspector";
import type { ToolContext } from "./packages/core/src/types";

const plugin = new DevToolsInspectorPlugin();

const ctx: ToolContext = {
  issueId: 1,
  stage: "verify",
  env: process.env as Record<string, string>,
  config: {
    pageFile: "examples/wordsearch/bad-margins.html"
  }
};

console.log("Testing with INVALID margins (should fail)...\n");

const result = await plugin.execute(ctx);

console.log("=== RESULTS ===");
console.log(`Success: ${result.success}`);
console.log(`Passed: ${result.validation?.passed}`);
console.log("");

if (result.validation?.findings) {
  console.log("Findings:");
  for (const finding of result.validation.findings) {
    console.log(`  [${finding.severity.toUpperCase()}] ${finding.message}`);
  }
}

// Verify errors were detected
const hasErrors = result.validation?.findings.some(f => f.severity === "error");
if (!hasErrors) {
  console.error("\n❌ Test FAILED: Expected errors for margins <36px but none found!");
  process.exit(1);
}

console.log("\n✅ Test PASSED: Correctly detected margin violations!");
