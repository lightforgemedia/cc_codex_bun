import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { ToolResult, Finding } from "@adls/core/types";

/**
 * Report writer utility for generating validation reports from templates
 */

interface ReportData {
  issueId: string | number;
  stage: string;
  pageFile?: string;
  validators: Array<{
    name: string;
    type: string;
    duration: number;
    result: boolean;
    details?: string;
  }>;
  findings: Finding[];
  suggestions: string[];
  escalate: boolean;
  escalationReason?: string;
  totalDuration: number;
  modelsUsed: string[];
  screenshotPath?: string;
  rawResultsPath?: string;
}

/**
 * Generate a validation report from template
 */
export function writeValidationReport(data: ReportData): string {
  const templatePath = join(process.cwd(), "docs/templates/validation-report.md");
  const template = readFileSync(templatePath, "utf-8");

  const timestamp = new Date().toISOString();
  const passed = data.findings.filter(f => f.severity === "error").length === 0;
  const errorCount = data.findings.filter(f => f.severity === "error").length;
  const warningCount = data.findings.filter(f => f.severity === "warning").length;
  const infoCount = data.findings.filter(f => f.severity === "info").length;

  // Build validator details sections
  const validatorSections = data.validators.map(v => `### ${v.name}
- **Type:** ${v.type}
- **Duration:** ${v.duration}ms
- **Result:** ${v.result ? "✅ PASS" : "❌ FAIL"}
${v.details ? `\n${v.details}` : ""}`).join("\n\n");

  // Build findings list
  const findingsList = data.findings.length > 0
    ? data.findings.map(f => {
        const emoji = f.severity === "error" ? "🔴" : f.severity === "warning" ? "🟡" : "🔵";
        return `${emoji} **[${f.severity.toUpperCase()}]** ${f.message}`;
      }).join("\n")
    : "*No findings*";

  // Build suggestions list
  const suggestionsList = data.suggestions.length > 0
    ? data.suggestions.map(s => `- ${s}`).join("\n")
    : "*No suggestions*";

  // Replace template variables
  let report = template
    .replace(/{{ISSUE_ID}}/g, String(data.issueId))
    .replace(/{{TIMESTAMP}}/g, timestamp)
    .replace(/{{STAGE}}/g, data.stage)
    .replace(/{{STATUS}}/g, passed ? "✅ PASSED" : "❌ FAILED")
    .replace(/{{PASS_FAIL}}/g, passed ? "✅ PASS" : "❌ FAIL")
    .replace(/{{TOTAL_FINDINGS}}/g, String(data.findings.length))
    .replace(/{{ERROR_COUNT}}/g, String(errorCount))
    .replace(/{{WARNING_COUNT}}/g, String(warningCount))
    .replace(/{{INFO_COUNT}}/g, String(infoCount))
    .replace(/{{VALIDATOR_DETAILS}}/g, validatorSections)
    .replace(/{{FINDINGS_LIST}}/g, findingsList)
    .replace(/{{SUGGESTIONS_LIST}}/g, suggestionsList)
    .replace(/{{ESCALATE}}/g, data.escalate ? "⚠️ YES" : "✅ NO")
    .replace(/{{ESCALATION_REASON}}/g, data.escalationReason || "*No escalation needed*")
    .replace(/{{TOTAL_DURATION}}/g, String(data.totalDuration))
    .replace(/{{VALIDATOR_COUNT}}/g, String(data.validators.length))
    .replace(/{{MODELS_USED}}/g, data.modelsUsed.join(", "))
    .replace(/{{PAGE_FILE}}/g, data.pageFile || "N/A")
    .replace(/{{SCREENSHOT_PATH}}/g, data.screenshotPath || "N/A")
    .replace(/{{RAW_RESULTS_PATH}}/g, data.rawResultsPath || "N/A");

  // Write report to file
  const reportsDir = join(process.cwd(), ".agent-loop/validation-reports");
  mkdirSync(reportsDir, { recursive: true });

  // Include validator name in filename to avoid overwriting
  const validatorSlug = data.validators[0]?.name.replace(/[^a-z0-9]/gi, '-') || "unknown";
  const reportPath = join(reportsDir, `issue-${data.issueId}-${validatorSlug}.md`);
  writeFileSync(reportPath, report, "utf-8");

  return reportPath;
}

/**
 * Helper to convert ToolResult to ReportData
 */
export function toolResultToReportData(
  issueId: string | number,
  stage: string,
  validatorName: string,
  validatorType: string,
  result: ToolResult,
  pageFile?: string,
  modelsUsed: string[] = []
): ReportData {
  return {
    issueId,
    stage,
    pageFile,
    validators: [{
      name: validatorName,
      type: validatorType,
      duration: result.metrics?.duration || 0,
      result: result.success,
      details: result.validation?.findings
        ? `Found ${result.validation.findings.length} findings`
        : undefined
    }],
    findings: result.validation?.findings || [],
    suggestions: result.validation?.suggestions || [],
    escalate: result.validation?.escalate || false,
    escalationReason: result.validation?.escalate
      ? "Validator requested human review"
      : undefined,
    totalDuration: result.metrics?.duration || 0,
    modelsUsed: modelsUsed.length > 0 ? modelsUsed : [validatorName],
  };
}

/**
 * Combined report data from multiple validators
 */
interface CombinedReportData {
  issueId: string | number;
  stage: string;
  pageFile?: string;
  validatorResults: Array<{
    name: string;
    type: string;
    duration: number;
    result: boolean;
    findings: Finding[];
    suggestions: string[];
  }>;
  screenshotPath?: string;
  individualReportPaths: string[];
}

/**
 * Generate a combined validation report from multiple validators
 */
export function writeCombinedValidationReport(data: CombinedReportData): string {
  const templatePath = join(process.cwd(), "docs/templates/combined-validation-report.md");
  const template = readFileSync(templatePath, "utf-8");

  const timestamp = new Date().toISOString();

  // Aggregate all findings
  const allFindings = data.validatorResults.flatMap(v => v.findings);
  const errorCount = allFindings.filter(f => f.severity === "error").length;
  const warningCount = allFindings.filter(f => f.severity === "warning").length;
  const infoCount = allFindings.filter(f => f.severity === "info").length;
  const passed = errorCount === 0;

  // Aggregate suggestions (unique only)
  const allSuggestions = [...new Set(data.validatorResults.flatMap(v => v.suggestions))];

  // Calculate total duration
  const totalDuration = data.validatorResults.reduce((sum, v) => sum + v.duration, 0);

  // Check escalation
  const anyEscalation = data.validatorResults.some(v => !v.result);

  // Build validator details
  const validatorSections = data.validatorResults.map(v => `### ${v.name}
- **Type:** ${v.type}
- **Duration:** ${v.duration}ms
- **Result:** ${v.result ? "✅ PASS" : "❌ FAIL"}
- **Findings:** ${v.findings.length} (${v.findings.filter(f => f.severity === "error").length} errors, ${v.findings.filter(f => f.severity === "warning").length} warnings)`).join("\n\n");

  // Build findings list
  const findingsList = allFindings.length > 0
    ? allFindings.map(f => {
        const emoji = f.severity === "error" ? "🔴" : f.severity === "warning" ? "🟡" : "🔵";
        return `${emoji} **[${f.severity.toUpperCase()}]** ${f.message}`;
      }).join("\n")
    : "*No findings*";

  // Build suggestions list
  const suggestionsList = allSuggestions.length > 0
    ? allSuggestions.map(s => `- ${s}`).join("\n")
    : "*No suggestions*";

  // Build individual report links (relative to combined report location)
  const reportLinks = data.individualReportPaths.map(path => {
    const filename = path.split("/").pop();
    // Since combined report is in same directory, just use filename
    return `  - [${filename}](${filename})`;
  }).join("\n");

  // Determine next steps
  let nextSteps = "";
  if (errorCount > 0) {
    nextSteps = "1. Fix all errors listed above\n2. Re-run validation\n3. Review warnings and address if possible";
  } else if (warningCount > 0) {
    nextSteps = "1. Review warnings and decide if fixes are needed\n2. Re-run validation to confirm\n3. Proceed to next stage if acceptable";
  } else {
    nextSteps = "✅ All validators passed - proceed to next stage";
  }

  // Replace template variables
  const report = template
    .replace(/{{ISSUE_ID}}/g, String(data.issueId))
    .replace(/{{TIMESTAMP}}/g, timestamp)
    .replace(/{{STAGE}}/g, data.stage)
    .replace(/{{STATUS}}/g, passed ? "✅ PASSED" : "❌ FAILED")
    .replace(/{{PASS_FAIL}}/g, passed ? "✅ PASS" : "❌ FAIL")
    .replace(/{{TOTAL_FINDINGS}}/g, String(allFindings.length))
    .replace(/{{ERROR_COUNT}}/g, String(errorCount))
    .replace(/{{WARNING_COUNT}}/g, String(warningCount))
    .replace(/{{INFO_COUNT}}/g, String(infoCount))
    .replace(/{{VALIDATOR_COUNT}}/g, String(data.validatorResults.length))
    .replace(/{{TOTAL_DURATION}}/g, String(totalDuration))
    .replace(/{{VALIDATOR_DETAILS}}/g, validatorSections)
    .replace(/{{FINDINGS_LIST}}/g, findingsList)
    .replace(/{{SUGGESTIONS_LIST}}/g, suggestionsList)
    .replace(/{{ESCALATE}}/g, anyEscalation ? "⚠️ YES" : "✅ NO")
    .replace(/{{ESCALATION_REASON}}/g, anyEscalation ? "One or more validators failed - human review recommended" : "*No escalation needed*")
    .replace(/{{PAGE_FILE}}/g, data.pageFile || "N/A")
    .replace(/{{SCREENSHOT_PATH}}/g, data.screenshotPath || "N/A")
    .replace(/{{INDIVIDUAL_REPORT_LINKS}}/g, reportLinks)
    .replace(/{{NEXT_STEPS}}/g, nextSteps);

  // Write combined report
  const reportsDir = join(process.cwd(), ".agent-loop/validation-reports");
  mkdirSync(reportsDir, { recursive: true });

  const reportPath = join(reportsDir, `issue-${data.issueId}-combined.md`);
  writeFileSync(reportPath, report, "utf-8");

  return reportPath;
}
