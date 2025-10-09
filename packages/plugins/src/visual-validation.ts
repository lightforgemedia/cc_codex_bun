import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/types";
import { renderFileToPng } from "@adls/render/screenshot";
import { claudeVisionAnalyzePng } from "@adls/ai/claude";
import { codexVisionAnalyzePng } from "@adls/ai/codex";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeValidationReport, toolResultToReportData } from "./report-writer";

/**
 * Load prompt from markdown file
 */
function loadPrompt(filename: string): string {
  const promptPath = join(process.cwd(), "docs/prompts", filename);
  return readFileSync(promptPath, "utf-8");
}

/**
 * Parse vision response to extract issues
 * Handles both structured JSON and natural language responses
 */
function parseIssues(raw: string): { ok: boolean; issues: Finding[] } {
  try {
    // Try to extract JSON object from response first
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const json = JSON.parse(jsonMatch[0]);
        const issues: Finding[] = [];

        if (Array.isArray(json.issues)) {
          for (const issue of json.issues) {
            issues.push({
              severity: issue.severity === "error" ? "error" :
                       issue.severity === "info" ? "info" : "warning",
              message: issue.message || "Unknown issue"
            });
          }
        }

        return {
          ok: json.ok === true,
          issues
        };
      } catch (parseError) {
        // JSON parsing failed, fall through to natural language parsing
      }
    }

    // Parse natural language response (for Codex)
    const issues: Finding[] = [];
    const lines = raw.split('\n').map(line => line.trim()).filter(line => line.length > 0);

    // Look for error/warning/info keywords and extract messages
    let foundIssues = false;
    for (const line of lines) {
      const lowerLine = line.toLowerCase();

      // Skip common non-issue lines
      if (lowerLine.includes('no issues') || lowerLine.includes('looks good') ||
          lowerLine.includes('all good') || lowerLine.includes('passes validation')) {
        continue;
      }

      // Detect severity
      let severity: "error" | "warning" | "info" = "info";
      if (lowerLine.includes('error') || lowerLine.includes('must fix') ||
          lowerLine.includes('critical') || lowerLine.includes('fail')) {
        severity = "error";
      } else if (lowerLine.includes('warning') || lowerLine.includes('should') ||
                 lowerLine.includes('concern')) {
        severity = "warning";
      }

      // Extract issue if line contains problem indicators
      if (lowerLine.includes('margin') || lowerLine.includes('text') ||
          lowerLine.includes('grid') || lowerLine.includes('cutoff') ||
          lowerLine.includes('clip') || lowerLine.includes('issue') ||
          lowerLine.includes('problem') || severity !== "info") {

        // Clean up the message
        let message = line.replace(/^[-*•]\s*/, '').replace(/^\d+\.\s*/, '');
        if (message.length > 0 && message.length < 500) {
          issues.push({ severity, message });
          foundIssues = true;
        }
      }
    }

    // If no structured issues found, treat entire response as info
    if (!foundIssues && raw.length > 0) {
      issues.push({
        severity: "info",
        message: raw.slice(0, 200) // First 200 chars
      });
    }

    return {
      ok: issues.filter(i => i.severity === "error").length === 0,
      issues
    };
  } catch (error) {
    return {
      ok: false,
      issues: [{
        severity: "error",
        message: `Failed to parse vision response: ${error instanceof Error ? error.message : String(error)}`
      }]
    };
  }
}

/**
 * Dual Vision Validation Plugin
 *
 * Uses both Claude SDK and Codex CLI to analyze screenshots and cross-validate results.
 * Detects disagreements between models and escalates when >50% disagreement occurs.
 */
export class VisualValidationPlugin implements ToolPlugin {
  name = "visual-validation";
  type: "validator" = "validator";

  estimateDuration(): number {
    return 15000; // 15 seconds
  }

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "verify" || ctx.stage === "review";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const startTime = Date.now();

    // Get page file from context config or use default
    const pageFile = (ctx.config?.pageFile as string) ?? "examples/wordsearch/page.html";
    const selector = ctx.config?.selector as (string | undefined);

    // Render HTML to PNG
    const png = await renderFileToPng(pageFile, selector);
    const b64 = png.toString("base64");

    // Always use Claude; optionally use Codex CLI for a second opinion
    const useCodex = process.env.CODEX_CLI_DISABLED !== "true";

    // Load prompts from markdown files
    const claudePrompt = loadPrompt("claude-vision-kdp.md");
    const codexPrompt = loadPrompt("codex-vision-kdp.md");

    // Run both vision analyses in parallel (with error handling for Codex)
    // Use different prompts: Claude handles JSON well, Codex prefers natural language
    const [claudeResult, codexResult] = await Promise.all([
      claudeVisionAnalyzePng(b64, claudePrompt),
      useCodex ? codexVisionAnalyzePng(b64, codexPrompt).catch(err => ({ error: err.message })) : Promise.resolve(null)
    ]);

    const findings: Finding[] = [];
    let claudeOk = false;
    let codexOk = true; // Default true if Codex disabled

    // Process Claude response
    if (!claudeResult.success) {
      findings.push({
        severity: "error",
        message: `Claude vision analysis failed: ${claudeResult.error}`
      });
    } else {
      const claudeParsed = parseIssues(claudeResult.textContent);
      claudeOk = claudeParsed.ok;
      findings.push(...claudeParsed.issues);
    }

    // Process Codex response if enabled
    if (useCodex && codexResult) {
      // Check if Codex returned an error
      if ((codexResult as any).error) {
        findings.push({
          severity: "warning",
          message: `Codex vision analysis failed: ${(codexResult as any).error}`
        });
        // Don't set codexOk to false - treat as if Codex was disabled
      } else {
        const codexText = typeof codexResult === "string" ? codexResult :
                         (codexResult as any)?.output_text ?? JSON.stringify(codexResult);

        const codexParsed = parseIssues(codexText);
        codexOk = codexParsed.ok;

        // Add Codex-specific findings with a note
        for (const issue of codexParsed.issues) {
          findings.push({
            ...issue,
            message: `[Codex] ${issue.message}`
          });
        }
      }
    }

    // Detect disagreement between models (only if Codex succeeded)
    let escalate = false;
    if (useCodex && codexResult && !(codexResult as any).error && claudeOk !== codexOk) {
      escalate = true;
      findings.push({
        severity: "warning",
        message: `Model disagreement detected: Claude says ${claudeOk ? "OK" : "NOT OK"}, Codex says ${codexOk ? "OK" : "NOT OK"}. Human review recommended.`
      });
    }

    // Overall pass if both models agree it's OK and no errors
    const passed = claudeOk && codexOk && !findings.some(f => f.severity === "error");

    const duration = Date.now() - startTime;

    const result: ToolResult = {
      success: passed,
      validation: {
        validator: "vision-dual",
        passed,
        findings,
        suggestions: findings.length
          ? ["Review margin spacing and grid alignment", "Re-render and re-check after fixes"]
          : [],
        escalate
      },
      metrics: { duration }
    };

    // Write validation report to markdown
    const issueId = ctx.issueId || "unknown";
    const modelsUsed = useCodex ? ["Claude Vision", "Codex Vision"] : ["Claude Vision"];
    const reportData = toolResultToReportData(
      issueId,
      ctx.stage,
      "visual-validation",
      "validator",
      result,
      pageFile,
      modelsUsed
    );

    const reportPath = writeValidationReport(reportData);
    console.log(`   📝 Report: ${reportPath}`);

    return result;
  }
}
