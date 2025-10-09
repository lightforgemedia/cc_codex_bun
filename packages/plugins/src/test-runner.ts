import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/types";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { writeValidationReport, toolResultToReportData } from "./report-writer";

/**
 * Test Runner Plugin
 *
 * Runs test suite using Bun test runner.
 * Provides deterministic validation of code correctness through automated tests.
 */
export class TestRunnerPlugin implements ToolPlugin {
  name = "test-runner";
  type: "validator" = "validator";

  estimateDuration(): number {
    return 10000; // 10 seconds (test execution)
  }

  isApplicable(ctx: ToolContext): boolean {
    // Applicable in verify stage for projects with tests
    if (ctx.stage !== "verify") return false;

    const projectPath = ctx.config?.projectPath as string | undefined;
    if (!projectPath) return false;

    // Check if there's a tests directory or package.json with test script
    const testsDir = join(projectPath, "tests");
    const testDir = join(projectPath, "test");
    const packageJson = join(projectPath, "package.json");

    return existsSync(testsDir) || existsSync(testDir) || existsSync(packageJson);
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];

    const projectPath = (ctx.config?.projectPath as string) || process.cwd();

    try {
      const { stdout, stderr, exitCode } = await this.runTests(projectPath);

      // Note: Bun outputs test results to stderr, not stdout

      if (exitCode === 0) {
        // Parse test results to get test count (check both stdout and stderr)
        const combinedOutput = stdout + "\n" + stderr;
        const testCount = this.extractTestCount(combinedOutput);
        const passCount = this.extractPassCount(combinedOutput);

        let message = "All tests passed";
        if (passCount && testCount) {
          message = `${passCount} tests passed (${testCount} total)`;
        } else if (passCount) {
          message = `${passCount} tests passed`;
        } else if (testCount) {
          message = `All ${testCount} tests passed`;
        }

        findings.push({
          severity: "info",
          message
        });
      } else {
        // Parse test failures
        const failures = this.parseTestFailures(stdout + stderr);

        if (failures.length === 0) {
          // Generic error if we can't parse
          findings.push({
            severity: "error",
            message: `Tests failed with exit code ${exitCode}`
          });
          if (stderr) {
            findings.push({
              severity: "error",
              message: `Test output: ${stderr.slice(0, 500)}`
            });
          }
        } else {
          findings.push(...failures);
        }
      }
    } catch (error) {
      findings.push({
        severity: "error",
        message: `Test execution failed: ${error instanceof Error ? error.message : String(error)}`
      });
    }

    const duration = Date.now() - startTime;
    const passed = findings.every(f => f.severity !== "error");

    const result: ToolResult = {
      success: passed,
      validation: {
        validator: "test-runner",
        passed,
        findings,
        suggestions: passed
          ? []
          : [
              "Fix failing tests listed above",
              "Run 'bun test' locally to debug",
              "Check test assertions and expected behavior"
            ]
      },
      metrics: { duration }
    };

    // Write validation report
    const issueId = ctx.issueId || "unknown";
    const reportData = toolResultToReportData(
      issueId,
      ctx.stage,
      "test-runner",
      "validator",
      result,
      projectPath,
      ["Bun Test Runner"]
    );

    const reportPath = writeValidationReport(reportData);
    console.log(`   📝 Report: ${reportPath}`);

    return result;
  }

  /**
   * Run tests using Bun
   */
  private async runTests(
    projectPath: string
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    return new Promise((resolve, reject) => {
      const proc = spawn("bun", ["test"], {
        cwd: projectPath,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, FORCE_COLOR: "0" } // Disable colors for easier parsing
      });

      let stdout = "";
      let stderr = "";

      proc.stdout.on("data", chunk => {
        stdout += chunk.toString();
      });

      proc.stderr.on("data", chunk => {
        stderr += chunk.toString();
      });

      proc.on("close", code => {
        resolve({
          stdout,
          stderr,
          exitCode: code || 0
        });
      });

      proc.on("error", error => {
        reject(error);
      });
    });
  }

  /**
   * Extract test count from output
   */
  private extractTestCount(output: string): string | null {
    // Bun format: "Ran X tests across Y files"
    const match = output.match(/Ran\s+(\d+)\s+tests?/i);
    if (match) {
      return match[1];
    }

    // Alternative format: "X tests | Y passed"
    const altMatch = output.match(/(\d+)\s+tests?\s+\|\s+(\d+)\s+passed/i);
    if (altMatch) {
      return altMatch[1];
    }

    return null;
  }

  /**
   * Extract pass count from output
   */
  private extractPassCount(output: string): string | null {
    // Bun format: "X pass"
    const match = output.match(/(\d+)\s+pass/i);
    if (match) {
      return match[1];
    }

    // Alternative format: "X tests | Y passed"
    const altMatch = output.match(/(\d+)\s+tests?\s+\|\s+(\d+)\s+passed/i);
    if (altMatch) {
      return altMatch[2];
    }

    return null;
  }

  /**
   * Parse test failures from output
   */
  private parseTestFailures(output: string): Finding[] {
    const findings: Finding[] = [];
    const lines = output.split("\n");

    // Look for test failure patterns
    let inFailure = false;
    let currentTest = "";
    let failureDetails: string[] = [];

    for (const line of lines) {
      // Bun test failure starts with "FAIL" or "✗"
      if (line.match(/^(FAIL|✗)/)) {
        // Save previous failure if exists
        if (currentTest && failureDetails.length > 0) {
          findings.push({
            severity: "error",
            message: `${currentTest}: ${failureDetails.join(" ").slice(0, 200)}`
          });
        }

        currentTest = line.replace(/^(FAIL|✗)\s*/, "").trim();
        failureDetails = [];
        inFailure = true;
      } else if (inFailure && line.trim().startsWith("Expected:")) {
        failureDetails.push(line.trim());
      } else if (inFailure && line.trim().startsWith("Received:")) {
        failureDetails.push(line.trim());
        inFailure = false; // End of this failure
      } else if (line.match(/^\s+at\s+/)) {
        // Stack trace line - skip
        continue;
      }
    }

    // Save last failure
    if (currentTest && failureDetails.length > 0) {
      findings.push({
        severity: "error",
        message: `${currentTest}: ${failureDetails.join(" ").slice(0, 200)}`
      });
    }

    // Also check for summary line
    const failureMatch = output.match(/(\d+)\s+failed/i);
    if (failureMatch && findings.length === 0) {
      findings.push({
        severity: "error",
        message: `${failureMatch[1]} test(s) failed - see test output for details`
      });
    }

    return findings;
  }
}
