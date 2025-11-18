#!/usr/bin/env bun
/**
 * ADLS Agent Loop Orchestrator
 *
 * Runs the VERIFY→REVIEW validation workflow for KDP puzzle pages.
 */

import { renderFileToPng } from "@adls/render/screenshot";
import { VisualValidationPlugin } from "@adls/plugins/src/visual-validation";
import { DevToolsInspectorPlugin } from "@adls/plugins/src/devtools-inspector";
import { EscalationGatePlugin } from "@adls/plugins/src/escalation-gate";
import { writeCombinedValidationReport } from "@adls/plugins/src/report-writer";
import type { ToolContext, ToolResult } from "@adls/core/types";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

/**
 * Main orchestration function
 */
export async function runValidation(htmlPath: string, issueNumber: number) {
  console.log(`\n🔍 Processing issue #${issueNumber}...`);
  console.log(`📄 HTML file: ${htmlPath}\n`);

  const startTime = Date.now();
  const allResults: ToolResult[] = [];
  const logLines: string[] = [];

  try {
    // Ensure artifacts directory exists
    const artifactsDir = ".agent-loop/artifacts";
    if (!existsSync(artifactsDir)) {
      await mkdir(artifactsDir, { recursive: true });
    }

    // Log helper
    const log = (message: string) => {
      console.log(message);
      logLines.push(`[${new Date().toISOString()}] ${message}`);
    };

    // VERIFY Stage - Step 1: Render screenshot
    log("📸 Rendering screenshot...");
    const screenshot = await renderFileToPng(htmlPath);
    log(`   ✓ Screenshot rendered (${screenshot.length} bytes)`);

    // Create base context
    const baseContext: ToolContext = {
      issueId: issueNumber,
      stage: "verify",
      env: process.env as Record<string, string>,
      config: {
        pageFile: htmlPath
      }
    };

    // VERIFY Stage - Step 2: Run VisualValidationPlugin
    log("\n🔬 Running VisualValidationPlugin...");
    const visualPlugin = new VisualValidationPlugin();
    const visualResult = await visualPlugin.execute(baseContext);
    allResults.push(visualResult);

    log(`   ${visualResult.success ? "✓" : "✗"} Visual validation ${visualResult.success ? "passed" : "failed"} (${visualResult.metrics?.duration}ms)`);
    if (visualResult.validation?.findings) {
      for (const finding of visualResult.validation.findings) {
        log(`     [${finding.severity.toUpperCase()}] ${finding.message}`);
      }
    }

    // VERIFY Stage - Step 3: Run DevToolsInspectorPlugin
    log("\n🔧 Running DevToolsInspectorPlugin...");
    const devtoolsPlugin = new DevToolsInspectorPlugin();
    const devtoolsResult = await devtoolsPlugin.execute(baseContext);
    allResults.push(devtoolsResult);

    log(`   ${devtoolsResult.success ? "✓" : "✗"} DOM inspection ${devtoolsResult.success ? "passed" : "failed"} (${devtoolsResult.metrics?.duration}ms)`);
    if (devtoolsResult.validation?.findings) {
      for (const finding of devtoolsResult.validation.findings) {
        log(`     [${finding.severity.toUpperCase()}] ${finding.message}`);
      }
    }

    // REVIEW Stage - Step 4: Run EscalationGatePlugin
    log("\n📋 Running EscalationGatePlugin...");
    const reviewContext: ToolContext = {
      ...baseContext,
      stage: "review",
      previousResults: allResults
    };

    const escalationPlugin = new EscalationGatePlugin();
    const escalationResult = await escalationPlugin.execute(reviewContext);
    allResults.push(escalationResult);

    const escalated = escalationResult.validation?.escalate || false;
    log(`   ${escalated ? "⚠️" : "✓"} Escalation ${escalated ? "triggered" : "not needed"} (${escalationResult.metrics?.duration}ms)`);
    if (escalationResult.validation?.findings) {
      for (const finding of escalationResult.validation.findings) {
        log(`     [${finding.severity.toUpperCase()}] ${finding.message}`);
      }
    }

    // Generate combined report
    log("\n📊 Generating combined report...");

    const individualReportPaths: string[] = [];
    const validatorResults = [];

    // Visual validation
    if (visualResult.validation) {
      individualReportPaths.push(`.agent-loop/validation-reports/issue-${issueNumber}-visual-validation.md`);
      validatorResults.push({
        name: "visual-validation",
        type: "validator",
        duration: visualResult.metrics?.duration || 0,
        result: visualResult.success,
        findings: visualResult.validation.findings || [],
        suggestions: visualResult.validation.suggestions || []
      });
    }

    // DevTools validation
    if (devtoolsResult.validation) {
      individualReportPaths.push(`.agent-loop/validation-reports/issue-${issueNumber}-devtools-inspector.md`);
      validatorResults.push({
        name: "devtools-inspector",
        type: "validator",
        duration: devtoolsResult.metrics?.duration || 0,
        result: devtoolsResult.success,
        findings: devtoolsResult.validation.findings || [],
        suggestions: devtoolsResult.validation.suggestions || []
      });
    }

    const combinedReportPath = writeCombinedValidationReport({
      issueId: issueNumber,
      stage: "verify",
      pageFile: htmlPath,
      validatorResults,
      screenshotPath: `${artifactsDir}/${issueNumber}-screenshot.png`,
      individualReportPaths
    });

    log(`   ✓ Combined report: ${combinedReportPath}`);

    // Save artifacts
    log("\n💾 Saving artifacts...");

    const screenshotPath = `${artifactsDir}/${issueNumber}-screenshot.png`;
    await writeFile(screenshotPath, screenshot);
    log(`   ✓ Screenshot: ${screenshotPath}`);

    const allFindings = allResults.flatMap(r => r.validation?.findings || []);
    const findingsPath = `${artifactsDir}/${issueNumber}-findings.json`;
    await writeFile(findingsPath, JSON.stringify({ findings: allFindings }, null, 2));
    log(`   ✓ Findings: ${findingsPath}`);

    const logPath = `${artifactsDir}/${issueNumber}.log`;
    await writeFile(logPath, logLines.join("\n"));
    log(`   ✓ Log: ${logPath}`);

    // Determine exit code
    const totalDuration = Date.now() - startTime;
    const hasErrors = allFindings.some(f => f.severity === "error");

    log(`\n⏱️  Total duration: ${totalDuration}ms`);

    if (escalated) {
      log("\n⚠️  Escalated to GitHub - human review required");
      if (escalationResult.artifacts?.logs?.[0]) {
        log(`   View issue: ${escalationResult.artifacts.logs[0]}`);
      }
      process.exit(2);
    } else if (hasErrors) {
      log("\n❌ Validation failed - errors detected");
      process.exit(1);
    } else {
      log("\n✅ Validation passed!");
      process.exit(0);
    }

  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`\n❌ Orchestrator error: ${errorMsg}`);
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }

    // Save error log
    try {
      const errorLogPath = `.agent-loop/artifacts/${issueNumber}-error.log`;
      await writeFile(errorLogPath, logLines.join("\n") + `\n\nERROR: ${errorMsg}`);
    } catch {
      // Ignore error log write failures
    }

    process.exit(1);
  }
}

/**
 * CLI entry point
 */
function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.error("Usage: bun run start <html-file> <issue-number>");
    console.error("Example: bun run start examples/wordsearch/page.html 123");
    process.exit(1);
  }

  const htmlPath = args[0];
  const issueNumber = parseInt(args[1], 10);

  if (isNaN(issueNumber)) {
    console.error("Error: issue-number must be a valid integer");
    process.exit(1);
  }

  if (!existsSync(htmlPath)) {
    console.error(`Error: HTML file not found: ${htmlPath}`);
    process.exit(1);
  }

  runValidation(htmlPath, issueNumber);
}

main();
