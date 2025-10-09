#!/usr/bin/env bun
/**
 * ADLS Code Project Validator
 *
 * Runs VERIFY stage validation for TypeScript/JavaScript code projects.
 */

import { TypeScriptCompilerPlugin } from "@adls/plugins/src/typescript-compiler";
import { TestRunnerPlugin } from "@adls/plugins/src/test-runner";
import { EscalationGatePlugin } from "@adls/plugins/src/escalation-gate";
import { writeCombinedValidationReport } from "@adls/plugins/src/report-writer";
import type { ToolContext, ToolResult } from "@adls/core/types";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

/**
 * Main validation function
 */
async function validateProject(projectPath: string, issueNumber: number) {
  console.log(`\n🔍 Validating code project #${issueNumber}...`);
  console.log(`📁 Project path: ${projectPath}\n`);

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

    // Create base context
    const baseContext: ToolContext = {
      issueId: issueNumber,
      stage: "verify",
      env: process.env as Record<string, string>,
      config: {
        projectPath
      }
    };

    // VERIFY Stage - Step 1: TypeScript Compilation
    log("\n🔍 Running TypeScript Compiler...");
    const tsPlugin = new TypeScriptCompilerPlugin();

    if (tsPlugin.isApplicable(baseContext)) {
      const tsResult = await tsPlugin.execute(baseContext);
      allResults.push(tsResult);

      log(`   ${tsResult.success ? "✓" : "✗"} TypeScript ${tsResult.success ? "passed" : "failed"} (${tsResult.metrics?.duration}ms)`);
      if (tsResult.validation?.findings) {
        for (const finding of tsResult.validation.findings) {
          log(`     [${finding.severity.toUpperCase()}] ${finding.message}`);
        }
      }
    } else {
      log(`   ⚠️  TypeScript not applicable (no tsconfig.json found)`);
    }

    // VERIFY Stage - Step 2: Test Runner
    log("\n🧪 Running Tests...");
    const testPlugin = new TestRunnerPlugin();

    if (testPlugin.isApplicable(baseContext)) {
      const testResult = await testPlugin.execute(baseContext);
      allResults.push(testResult);

      log(`   ${testResult.success ? "✓" : "✗"} Tests ${testResult.success ? "passed" : "failed"} (${testResult.metrics?.duration}ms)`);
      if (testResult.validation?.findings) {
        for (const finding of testResult.validation.findings) {
          log(`     [${finding.severity.toUpperCase()}] ${finding.message}`);
        }
      }
    } else {
      log(`   ⚠️  Tests not applicable (no tests directory found)`);
    }

    // REVIEW Stage - Step 3: Escalation Gate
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

    // TypeScript
    const tsResult = allResults.find(r => r.validation?.validator === "typescript-compiler");
    if (tsResult?.validation) {
      individualReportPaths.push(`.agent-loop/validation-reports/issue-${issueNumber}-typescript-compiler.md`);
      validatorResults.push({
        name: "typescript-compiler",
        type: "validator",
        duration: tsResult.metrics?.duration || 0,
        result: tsResult.success,
        findings: tsResult.validation.findings || [],
        suggestions: tsResult.validation.suggestions || []
      });
    }

    // Tests
    const testResult = allResults.find(r => r.validation?.validator === "test-runner");
    if (testResult?.validation) {
      individualReportPaths.push(`.agent-loop/validation-reports/issue-${issueNumber}-test-runner.md`);
      validatorResults.push({
        name: "test-runner",
        type: "validator",
        duration: testResult.metrics?.duration || 0,
        result: testResult.success,
        findings: testResult.validation.findings || [],
        suggestions: testResult.validation.suggestions || []
      });
    }

    if (validatorResults.length > 0) {
      const combinedReportPath = writeCombinedValidationReport({
        issueId: issueNumber,
        stage: "verify",
        pageFile: projectPath,
        validatorResults,
        individualReportPaths
      });

      log(`   ✓ Combined report: ${combinedReportPath}`);
    }

    // Save artifacts
    log("\n💾 Saving artifacts...");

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
    console.error(`\n❌ Validator error: ${errorMsg}`);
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
    console.error("Usage: bun run validate-code-project <project-path> <issue-number>");
    console.error("Example: bun run validate-code-project examples/retry-utility 123");
    process.exit(1);
  }

  const projectPath = args[0];
  const issueNumber = parseInt(args[1], 10);

  if (isNaN(issueNumber)) {
    console.error("Error: issue-number must be a valid integer");
    process.exit(1);
  }

  if (!existsSync(projectPath)) {
    console.error(`Error: Project path not found: ${projectPath}`);
    process.exit(1);
  }

  validateProject(projectPath, issueNumber);
}

main();
