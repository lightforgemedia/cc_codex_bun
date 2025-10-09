import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/types";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { writeValidationReport, toolResultToReportData } from "./report-writer";

/**
 * TypeScript Compiler Plugin
 *
 * Runs TypeScript compiler (tsc --noEmit) to check for type errors.
 * Provides deterministic, fast validation of TypeScript code.
 */
export class TypeScriptCompilerPlugin implements ToolPlugin {
  name = "typescript-compiler";
  type: "validator" = "validator";

  estimateDuration(): number {
    return 5000; // 5 seconds (compilation)
  }

  isApplicable(ctx: ToolContext): boolean {
    // Applicable in verify stage for TypeScript projects
    if (ctx.stage !== "verify") return false;

    // Check if there's a tsconfig.json
    const projectPath = ctx.config?.projectPath as string | undefined;
    if (!projectPath) return false;

    const tsconfigPath = join(projectPath, "tsconfig.json");
    return existsSync(tsconfigPath);
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];

    const projectPath = (ctx.config?.projectPath as string) || process.cwd();
    const tsconfigPath = join(projectPath, "tsconfig.json");

    if (!existsSync(tsconfigPath)) {
      findings.push({
        severity: "error",
        message: `tsconfig.json not found at ${tsconfigPath}`
      });

      return {
        success: false,
        validation: {
          validator: "typescript-compiler",
          passed: false,
          findings,
          suggestions: ["Create a tsconfig.json file in the project root"]
        },
        metrics: { duration: Date.now() - startTime }
      };
    }

    try {
      const { stdout, stderr, exitCode } = await this.runTypeScript(projectPath);

      if (exitCode === 0) {
        findings.push({
          severity: "info",
          message: "TypeScript compilation successful - no type errors found"
        });
      } else {
        // Parse TypeScript errors
        const combinedOutput = stdout + stderr;
        const errors = this.parseTypeScriptErrors(combinedOutput);

        if (errors.length === 0) {
          // No parsed errors - attach raw compiler output for feedback loop
          findings.push({
            severity: "error",
            message: `TypeScript compilation failed with exit code ${exitCode}`
          });

          // Include full raw output (up to 2000 chars) for actionable feedback
          const rawOutput = combinedOutput.trim();
          if (rawOutput) {
            findings.push({
              severity: "error",
              message: `Compiler output:\n${rawOutput.slice(0, 2000)}${rawOutput.length > 2000 ? "..." : ""}`
            });
          }
        } else {
          findings.push(...errors);
        }
      }
    } catch (error) {
      findings.push({
        severity: "error",
        message: `TypeScript compiler execution failed: ${error instanceof Error ? error.message : String(error)}`
      });
    }

    const duration = Date.now() - startTime;
    const passed = findings.every(f => f.severity !== "error");

    const result: ToolResult = {
      success: passed,
      validation: {
        validator: "typescript-compiler",
        passed,
        findings,
        suggestions: passed
          ? []
          : [
              "Fix type errors listed above",
              "Run 'tsc --noEmit' locally to verify",
              "Check that all types are correctly imported"
            ]
      },
      metrics: { duration }
    };

    // Write validation report
    const issueId = ctx.issueId || "unknown";
    const reportData = toolResultToReportData(
      issueId,
      ctx.stage,
      "typescript-compiler",
      "validator",
      result,
      projectPath,
      ["TypeScript Compiler"]
    );

    const reportPath = writeValidationReport(reportData);
    console.log(`   📝 Report: ${reportPath}`);

    return result;
  }

  /**
   * Run TypeScript compiler
   */
  private async runTypeScript(
    projectPath: string
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    return new Promise((resolve, reject) => {
      const proc = spawn("npx", ["tsc", "--noEmit"], {
        cwd: projectPath,
        stdio: ["ignore", "pipe", "pipe"]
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
   * Parse TypeScript compiler errors from output
   */
  private parseTypeScriptErrors(output: string): Finding[] {
    const findings: Finding[] = [];
    const lines = output.split("\n");

    // TypeScript error format: file.ts(line,col): error TS####: message
    const errorRegex = /^(.+?)\((\d+),(\d+)\):\s*(error|warning)\s+TS(\d+):\s+(.+)$/;

    for (const line of lines) {
      const match = line.match(errorRegex);
      if (match) {
        const [, file, lineNum, col, level, code, message] = match;

        findings.push({
          severity: level === "error" ? "error" : "warning",
          message: `${file}:${lineNum}:${col} - TS${code}: ${message}`
        });
      }
    }

    // Also check for summary line: "Found X errors"
    const summaryMatch = output.match(/Found (\d+) errors?/);
    if (summaryMatch && findings.length === 0) {
      // We found errors but couldn't parse them - include raw output
      findings.push({
        severity: "error",
        message: `TypeScript found ${summaryMatch[1]} error(s) - see compiler output for details`
      });
    }

    return findings;
  }
}
