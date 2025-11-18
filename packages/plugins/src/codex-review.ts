/**
 * CodexReviewPlugin - Quality validation using Codex
 *
 * Uses Codex to review generated code for:
 * - Completeness (all requirements met)
 * - Code quality and best practices
 * - Test coverage adequacy
 * - Documentation completeness
 * - Potential bugs or issues
 */

import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/types";
import { codexTextResponse } from "@adls/ai/codex";
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

/**
 * CodexReview configuration
 */
export interface CodexReviewConfig {
  /** Model to use (default: gpt-5-codex - only supported model) */
  model?: string;
  /** Save review artifacts */
  saveArtifacts?: boolean;
  /** Artifacts directory */
  artifactsDir?: string;
  /** Repository root (for reading files) */
  repoRoot?: string;
}

/**
 * CodexReviewPlugin validates code quality using Codex
 */
export class CodexReviewPlugin implements ToolPlugin {
  name = "codex-review";
  type: "validator" = "validator";

  private config: Required<CodexReviewConfig>;

  constructor(config: CodexReviewConfig = {}) {
    this.config = {
      model: config.model || process.env.CODEX_MODEL || "gpt-5-codex",
      saveArtifacts: config.saveArtifacts ?? true,
      artifactsDir: config.artifactsDir || ".agent-loop/artifacts",
      repoRoot: config.repoRoot || process.cwd()
    };
  }

  estimateDuration(): number {
    return 30000; // 30 seconds for code review
  }

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "review";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];

    console.log(`      🔍 Running Codex code review (${this.config.model})...`);

    try {
      const projectPath = (ctx.config?.projectPath as string) || "";
      const planJson = ctx.config?.planJson as any;
      const files = ctx.config?.files as string[] || [];

      if (!projectPath || !planJson) {
        throw new Error("Missing projectPath or planJson in context");
      }

      // Load generated files
      const fileContents = await this.loadGeneratedFiles(projectPath, files);

      if (Object.keys(fileContents).length === 0) {
        throw new Error("No files found to review");
      }

      // Build review prompt
      const prompt = this.buildReviewPrompt(planJson, fileContents);

      // Query Codex for review with timeout
      console.log(`      📡 Calling Codex CLI (${this.config.model}) with 90s timeout...`);
      const response = await codexTextResponse(prompt, {
        timeout: 90000,  // 90 seconds for code review
        model: this.config.model,
        reasoningEffort: "medium"  // Balance quality vs speed
      });

      // Parse review response
      const review = this.parseReviewResponse(response);

      // Convert review to findings
      if (review.issues && Array.isArray(review.issues)) {
        for (const issue of review.issues) {
          findings.push({
            severity: issue.severity || "warning",
            message: issue.message || issue.description || "Unknown issue"
          });
        }
      }

      // Add overall assessment
      if (review.overall_assessment) {
        findings.push({
          severity: "info",
          message: `Overall: ${review.overall_assessment}`
        });
      }

      // Check if review passed
      const errorCount = findings.filter(f => f.severity === "error").length;
      const passed = errorCount === 0;

      console.log(`      ${passed ? "✅" : "❌"} Codex review ${passed ? "passed" : "failed"}`);
      if (!passed) {
        console.log(`      ⚠️  Found ${errorCount} issue(s)`);
      }

      // Save artifacts
      if (this.config.saveArtifacts) {
        await this.saveArtifacts(ctx.issueId, {
          rawResponse: response,
          review,
          findings,
          projectPath
        });
      }

      const duration = Date.now() - startTime;

      return {
        success: passed,
        validation: {
          validator: "codex-review",
          passed,
          findings,
          suggestions: passed
            ? []
            : [
                "Review Codex feedback above",
                "Address code quality issues",
                "Improve test coverage",
                "Add missing documentation"
              ]
        },
        metrics: { duration }
      };

    } catch (error) {
      const duration = Date.now() - startTime;

      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`      ❌ Codex review execution error: ${errorMessage}`);

      findings.push({
        severity: "error",
        message: `Codex review failed: ${errorMessage}`
      });

      return {
        success: false,
        validation: {
          validator: "codex-review",
          passed: false,
          findings,
          suggestions: ["Fix Codex review execution error"]
        },
        metrics: { duration }
      };
    }
  }

  /**
   * Load generated files from disk
   */
  private async loadGeneratedFiles(
    projectPath: string,
    files: string[]
  ): Promise<Record<string, string>> {
    const contents: Record<string, string> = {};

    for (const file of files) {
      try {
        const fullPath = join(this.config.repoRoot, file);
        if (existsSync(fullPath)) {
          contents[file] = readFileSync(fullPath, "utf-8");
        }
      } catch (error) {
        console.warn(`      ⚠️  Failed to load ${file}: ${error}`);
      }
    }

    return contents;
  }

  /**
   * Build review prompt
   */
  private buildReviewPrompt(
    planJson: any,
    fileContents: Record<string, string>
  ): string {
    return `# Code Review Request

You are a code reviewer. Review the following generated code for quality, completeness, and best practices.

## Implementation Plan

**Summary:** ${planJson.summary}

**Acceptance Criteria:**
${planJson.acceptanceCriteria.map((c: string) => `- ${c}`).join("\n")}

**Test Strategy:** ${planJson.testStrategy || "N/A"}

## Generated Files

${Object.entries(fileContents).map(([path, content]) => `
### ${path}
\`\`\`typescript
${content}
\`\`\`
`).join("\n")}

## Review Checklist

Evaluate the code on these dimensions:

1. **Completeness:** Are all acceptance criteria met?
2. **Code Quality:** Clean, readable, well-structured?
3. **TypeScript:** Proper types, no \`any\`, good patterns?
4. **Tests:** Adequate coverage, meaningful assertions?
5. **Documentation:** Clear comments, README complete?
6. **Best Practices:** Follows TypeScript/Bun conventions?
7. **Bugs:** Any obvious issues or edge cases missed?

## Output Format

Respond with JSON only:

\`\`\`json
{
  "overall_assessment": "Brief summary (1-2 sentences)",
  "completeness_score": 1-10,
  "quality_score": 1-10,
  "test_coverage_score": 1-10,
  "issues": [
    {
      "severity": "error" | "warning" | "info",
      "category": "completeness" | "quality" | "tests" | "docs" | "bugs",
      "message": "Description of issue",
      "file": "path/to/file.ts",
      "suggestion": "How to fix"
    }
  ],
  "strengths": ["What was done well"],
  "recommendations": ["Suggestions for improvement"]
}
\`\`\`

**Only mark as "error" if:**
- Acceptance criteria are NOT met
- Critical bugs that would break functionality
- Tests are missing or inadequate for core features

**Use "warning" for:**
- Code quality improvements
- Missing documentation
- Edge cases not handled

**Use "info" for:**
- Best practice suggestions
- Performance optimizations
- Nice-to-haves
`;
  }

  /**
   * Parse review response from Codex
   */
  private parseReviewResponse(response: string): any {
    let jsonStr = response.trim();

    // Remove markdown code fences if present
    if (jsonStr.startsWith("```json")) {
      jsonStr = jsonStr.replace(/^```json\s*/, "").replace(/\s*```$/, "");
    } else if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    try {
      return JSON.parse(jsonStr);
    } catch (error) {
      // Try to extract JSON from response
      const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }

      // Fallback: return raw response as issue
      return {
        overall_assessment: "Failed to parse review response",
        issues: [{
          severity: "warning",
          message: "Could not parse structured review, see raw response",
          file: "N/A"
        }],
        raw: response
      };
    }
  }

  /**
   * Save review artifacts
   */
  private async saveArtifacts(
    issueId: number,
    data: {
      rawResponse: string;
      review: any;
      findings: Finding[];
      projectPath: string;
    }
  ): Promise<void> {
    try {
      if (!existsSync(this.config.artifactsDir)) {
        mkdirSync(this.config.artifactsDir, { recursive: true });
      }

      const artifact = {
        issueId,
        timestamp: new Date().toISOString(),
        model: this.config.model,
        validator: "codex-review",
        projectPath: data.projectPath,
        review: data.review,
        findings: data.findings,
        rawResponse: data.rawResponse
      };

      const artifactPath = join(this.config.artifactsDir, `issue-${issueId}-codex-review.json`);
      writeFileSync(artifactPath, JSON.stringify(artifact, null, 2), "utf-8");

      console.log(`      💾 Saved Codex review artifact: ${artifactPath}`);
    } catch (error) {
      console.warn(`      ⚠️  Failed to save review artifacts: ${error}`);
    }
  }
}
