import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/types";
import { spawn } from "node:child_process";

/**
 * Escalation Gate Plugin
 *
 * Posts validation findings to GitHub issues when errors occur or models disagree,
 * enabling human review before proceeding.
 */
export class EscalationGatePlugin implements ToolPlugin {
  name = "escalation-gate";
  type: "validator" = "validator";

  estimateDuration(): number {
    return 2000; // 2 seconds (GitHub API call)
  }

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "review";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];

    // Check if escalation is disabled
    const escalationDisabled = process.env.GITHUB_ESCALATION_DISABLED === "true";

    // Get previous findings from context
    const previousFindings = (ctx.previousResults || [])
      .flatMap(r => r.validation?.findings || []);

    // Determine if escalation is needed
    const hasErrors = previousFindings.some(f => f.severity === "error");
    const hasEscalateFlag = (ctx.previousResults || [])
      .some(r => r.validation?.escalate === true);

    const shouldEscalate = hasErrors || hasEscalateFlag;

    let escalated = false;
    let commentUrl: string | null = null;

    if (shouldEscalate && !escalationDisabled) {
      try {
        // Format findings as markdown table
        const markdown = this.formatMarkdown(previousFindings, ctx);

        // Post comment to GitHub issue
        const issueNumber = ctx.issueId;
        await this.postGitHubComment(issueNumber, markdown);

        // Get issue URL (note: gh doesn't return comment ID, so we link to the issue)
        const repo = process.env.GITHUB_REPO || await this.getCurrentRepo();
        commentUrl = `https://github.com/${repo}/issues/${issueNumber}`;

        escalated = true;

        findings.push({
          severity: "info",
          message: `Escalated to GitHub issue #${issueNumber}`
        });
      } catch (error) {
        // Still mark as escalated even if posting failed - human review is needed
        escalated = true;
        findings.push({
          severity: "error",
          message: `Failed to post GitHub comment: ${error instanceof Error ? error.message : String(error)}`
        });
      }
    } else if (shouldEscalate && escalationDisabled) {
      findings.push({
        severity: "info",
        message: "Escalation skipped (GITHUB_ESCALATION_DISABLED=true)"
      });
    } else {
      findings.push({
        severity: "info",
        message: "No escalation needed (no errors or disagreements)"
      });
    }

    const duration = Date.now() - startTime;

    return {
      // Note: success=true means "plugin executed successfully" (even if it escalated)
      // The orchestrator should check validation.escalate to determine if human review is needed
      success: true,
      validation: {
        validator: "escalation-gate",
        passed: !escalated, // Pass if no escalation needed
        findings,
        suggestions: escalated
          ? ["Review findings on GitHub issue before proceeding"]
          : [],
        escalate: escalated
      },
      artifacts: {
        logs: commentUrl ? [commentUrl] : []
      },
      metrics: { duration }
    };
  }

  /**
   * Post a comment to a GitHub issue using gh CLI
   */
  private async postGitHubComment(issueNumber: number, body: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const proc = spawn("gh", ["issue", "comment", String(issueNumber), "--body", body], {
        stdio: ["ignore", "pipe", "pipe"]
      });

      let stdout = "";
      let stderr = "";

      proc.stdout.on("data", chunk => { stdout += chunk.toString(); });
      proc.stderr.on("data", chunk => { stderr += chunk.toString(); });

      proc.on("close", code => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`gh issue comment exited with code ${code}: ${stderr}`));
        }
      });

      proc.on("error", reject);
    });
  }

  /**
   * Get current repository from gh CLI
   */
  private async getCurrentRepo(): Promise<string> {
    return new Promise((resolve, reject) => {
      const proc = spawn("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], {
        stdio: ["ignore", "pipe", "pipe"]
      });

      let stdout = "";
      proc.stdout.on("data", chunk => { stdout += chunk.toString(); });
      proc.on("close", code => {
        if (code === 0) {
          resolve(stdout.trim());
        } else {
          reject(new Error("Failed to get current repo"));
        }
      });
      proc.on("error", reject);
    });
  }

  /**
   * Format findings as markdown table for GitHub comment
   */
  private formatMarkdown(findings: Finding[], ctx: ToolContext): string {
    const timestamp = new Date().toISOString();

    // Count findings by severity
    const errorCount = findings.filter(f => f.severity === "error").length;
    const warningCount = findings.filter(f => f.severity === "warning").length;
    const infoCount = findings.filter(f => f.severity === "info").length;

    // Group findings by validator source if available
    const rows = findings.map(f => {
      // Extract source from message prefix like "[Codex]" or use "Claude" as default
      let source = "validation";
      if (f.message.startsWith("[Codex]")) {
        source = "Codex";
      } else if (f.message.includes("Claude")) {
        source = "Claude";
      }

      // Clean up message (remove source prefix)
      const message = f.message.replace(/^\[Codex\]\s*/, "");

      const emoji = f.severity === "error" ? "🔴" : f.severity === "warning" ? "🟡" : "🔵";

      return `| ${emoji} ${f.severity} | ${message} | ${source} |`;
    }).join("\n");

    return `## 🚨 Validation Findings - Issue #${ctx.issueId}

**Timestamp:** ${timestamp}
**Stage:** ${ctx.stage}
**Status:** ❌ FAILED

### Summary

- 🔴 **Errors:** ${errorCount}
- 🟡 **Warnings:** ${warningCount}
- 🔵 **Info:** ${infoCount}

### Findings

| Severity | Message | Source |
|----------|---------|--------|
${rows}

### Detailed Reports (Local)

The following validation reports are available in your local repository:

\`\`\`
.agent-loop/validation-reports/issue-${ctx.issueId}-combined.md
.agent-loop/validation-reports/issue-${ctx.issueId}-visual-validation.md
.agent-loop/validation-reports/issue-${ctx.issueId}-devtools-inspector.md
\`\`\`

**View locally:**
\`\`\`bash
cat .agent-loop/validation-reports/issue-${ctx.issueId}-combined.md
\`\`\`

---

**Action needed:** Please review the findings above. Detailed validation reports are available in the agent's local working directory.

🤖 *Generated by ADLS EscalationGatePlugin*
`;
  }
}
