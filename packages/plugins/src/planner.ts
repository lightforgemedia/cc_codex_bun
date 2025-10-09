/**
 * PlannerPlugin - Generates implementation plans using Claude AI
 *
 * Takes GitHub issue description and produces:
 * - Step-by-step implementation plan
 * - Files to create or modify
 * - Acceptance criteria
 * - Complexity estimate
 */

import type { ToolPlugin, ToolContext, ToolResult } from "@adls/core/types";
import { claudeTextQuery } from "@adls/ai/claude";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

/**
 * Structure of a generated plan
 */
export interface ImplementationPlan {
  /** Summary of what needs to be done */
  summary: string;
  /** Ordered implementation steps */
  steps: string[];
  /** Files to create */
  filesToCreate: string[];
  /** Files to modify */
  filesToModify: string[];
  /** Acceptance criteria */
  acceptanceCriteria: string[];
  /** Estimated complexity (1-10) */
  complexity: number;
  /** Estimated time in minutes */
  estimatedTime?: number;
  /** Dependencies on other issues */
  dependencies?: number[];
  /** Test strategy description */
  testStrategy?: string;
  /** Similar patterns to reference */
  similarPatterns?: string[];
}

/**
 * Planner configuration
 */
export interface PlannerConfig {
  /** Model to use (default: claude-sonnet-4-5) */
  model?: string;
  /** Whether to save raw responses to artifacts */
  saveArtifacts?: boolean;
  /** Artifacts directory */
  artifactsDir?: string;
}

/**
 * PlannerPlugin generates implementation plans using Claude
 */
export class PlannerPlugin implements ToolPlugin {
  name = "planner";
  type: "implementer" = "implementer";

  private config: Required<PlannerConfig>;
  private systemPrompt: string;

  constructor(config: PlannerConfig = {}) {
    this.config = {
      model: config.model || "claude-sonnet-4-5-20250929",
      saveArtifacts: config.saveArtifacts ?? true,
      artifactsDir: config.artifactsDir || ".agent-loop/artifacts"
    };

    // Load system prompt
    const promptPath = join(__dirname, "prompts", "planner-system.md");
    try {
      this.systemPrompt = readFileSync(promptPath, "utf-8");
    } catch (error) {
      console.warn(`⚠️  Failed to load system prompt from ${promptPath}, using fallback`);
      this.systemPrompt = this.getFallbackSystemPrompt();
    }
  }

  estimateDuration(): number {
    return 15000; // 15 seconds for plan generation
  }

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "plan";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const startTime = Date.now();

    console.log(`      🧠 Generating plan for issue #${ctx.issueId}...`);

    try {
      // Extract issue details from context
      const issueTitle = (ctx.config?.issueTitle as string) || "Unknown Issue";
      const issueBody = (ctx.config?.issueBody as string) || "";

      // Build user prompt
      const userPrompt = this.buildUserPrompt(issueTitle, issueBody);

      // Query Claude
      console.log(`      📡 Calling Claude (${this.config.model})...`);
      const result = await claudeTextQuery(
        `${this.systemPrompt}\n\n---\n\n${userPrompt}`,
        {
          model: this.config.model,
          maxTurns: 1
        }
      );

      if (!result.success) {
        throw new Error(`Claude query failed: ${result.error}`);
      }

      console.log(`      ✅ Received response (${result.textContent.length} chars)`);

      // Parse JSON response
      const plan = this.parseJsonResponse(result.textContent);

      // Validate plan schema
      this.validatePlanSchema(plan);

      console.log(`      ✅ Plan generated successfully`);
      console.log(`      📝 Steps: ${plan.steps.length}`);
      console.log(`      📄 Files: ${plan.filesToCreate.length} new, ${plan.filesToModify.length} modified`);
      console.log(`      🎯 Complexity: ${plan.complexity}/10`);

      // Save artifacts if enabled
      if (this.config.saveArtifacts) {
        await this.saveArtifacts(ctx.issueId, {
          rawResponse: result.textContent,
          parsedPlan: plan,
          issueTitle,
          issueBody
        });
      }

      const duration = Date.now() - startTime;

      return {
        success: true,
        output: plan,
        artifacts: {
          files: this.config.saveArtifacts
            ? [`${this.config.artifactsDir}/issue-${ctx.issueId}-plan.json`]
            : []
        },
        metrics: {
          duration,
          tokensUsed: result.tokensUsed || 0
        }
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      console.error(`      ❌ Plan generation failed: ${error instanceof Error ? error.message : String(error)}`);

      return {
        success: false,
        output: {
          error: error instanceof Error ? error.message : String(error)
        },
        metrics: { duration }
      };
    }
  }

  /**
   * Build user prompt from issue details
   */
  private buildUserPrompt(title: string, body: string): string {
    return `# GitHub Issue

**Title:** ${title}

**Description:**
${body || "(No description provided)"}

---

Generate an implementation plan for this issue. Output ONLY valid JSON following the schema specified in the system prompt.`;
  }

  /**
   * Parse JSON response from Claude
   */
  private parseJsonResponse(response: string): ImplementationPlan {
    // Claude might wrap JSON in markdown code blocks
    let jsonStr = response.trim();

    // Remove markdown code fences if present
    if (jsonStr.startsWith("```json")) {
      jsonStr = jsonStr.replace(/^```json\s*/, "").replace(/\s*```$/, "");
    } else if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    // Try to parse
    try {
      return JSON.parse(jsonStr);
    } catch (error) {
      // If parsing fails, try to extract JSON from response
      const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }

      throw new Error(`Failed to parse JSON response: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Validate plan matches expected schema
   */
  private validatePlanSchema(plan: any): asserts plan is ImplementationPlan {
    const required = [
      "summary",
      "steps",
      "filesToCreate",
      "filesToModify",
      "acceptanceCriteria",
      "complexity"
    ];

    for (const field of required) {
      if (!(field in plan)) {
        throw new Error(`Plan missing required field: ${field}`);
      }
    }

    // Type validation
    if (typeof plan.summary !== "string") {
      throw new Error("Plan field 'summary' must be a string");
    }

    if (!Array.isArray(plan.steps) || plan.steps.length === 0) {
      throw new Error("Plan field 'steps' must be a non-empty array");
    }

    if (!Array.isArray(plan.filesToCreate)) {
      throw new Error("Plan field 'filesToCreate' must be an array");
    }

    if (!Array.isArray(plan.filesToModify)) {
      throw new Error("Plan field 'filesToModify' must be an array");
    }

    if (!Array.isArray(plan.acceptanceCriteria) || plan.acceptanceCriteria.length === 0) {
      throw new Error("Plan field 'acceptanceCriteria' must be a non-empty array");
    }

    if (typeof plan.complexity !== "number" || plan.complexity < 1 || plan.complexity > 10) {
      throw new Error("Plan field 'complexity' must be a number between 1 and 10");
    }

    // Optional fields type checking
    if (plan.estimatedTime !== undefined && typeof plan.estimatedTime !== "number") {
      throw new Error("Plan field 'estimatedTime' must be a number if provided");
    }

    if (plan.dependencies !== undefined && !Array.isArray(plan.dependencies)) {
      throw new Error("Plan field 'dependencies' must be an array if provided");
    }
  }

  /**
   * Save artifacts to disk for debugging
   */
  private async saveArtifacts(
    issueId: number,
    data: {
      rawResponse: string;
      parsedPlan: ImplementationPlan;
      issueTitle: string;
      issueBody: string;
    }
  ): Promise<void> {
    try {
      // Ensure artifacts directory exists
      if (!existsSync(this.config.artifactsDir)) {
        mkdirSync(this.config.artifactsDir, { recursive: true });
      }

      const artifact = {
        issueId,
        issueTitle: data.issueTitle,
        issueBody: data.issueBody,
        generatedAt: new Date().toISOString(),
        model: this.config.model,
        plan: data.parsedPlan,
        rawResponse: data.rawResponse
      };

      const artifactPath = join(this.config.artifactsDir, `issue-${issueId}-plan.json`);
      writeFileSync(artifactPath, JSON.stringify(artifact, null, 2), "utf-8");

      console.log(`      💾 Saved plan artifact: ${artifactPath}`);
    } catch (error) {
      console.warn(`      ⚠️  Failed to save artifacts: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Fallback system prompt if file not found
   */
  private getFallbackSystemPrompt(): string {
    return `You are an implementation planner. Analyze the GitHub issue and produce a detailed implementation plan.

Output ONLY valid JSON with this schema:

{
  "summary": "Brief description",
  "steps": ["Step 1", "Step 2"],
  "filesToCreate": ["path/to/new/file.ts"],
  "filesToModify": ["path/to/existing/file.ts"],
  "acceptanceCriteria": ["Criterion 1"],
  "complexity": 5,
  "estimatedTime": 75,
  "testStrategy": "How to validate this"
}

Be specific and reference existing patterns in the codebase (examples/sudoku-generator).`;
  }

  /**
   * Format plan as markdown for human review
   */
  formatPlanAsMarkdown(plan: ImplementationPlan): string {
    return `# Implementation Plan

## Summary
${plan.summary}

## Steps
${plan.steps.map((step, i) => `${i + 1}. ${step}`).join("\n")}

## Files to Create
${plan.filesToCreate.length > 0 ? plan.filesToCreate.map(f => `- ${f}`).join("\n") : "- None"}

## Files to Modify
${plan.filesToModify.length > 0 ? plan.filesToModify.map(f => `- ${f}`).join("\n") : "- None"}

## Acceptance Criteria
${plan.acceptanceCriteria.map(c => `- ${c}`).join("\n")}

## Test Strategy
${plan.testStrategy || "Standard TypeScript + test validation"}

## Metadata
- **Complexity:** ${plan.complexity}/10
- **Estimated Time:** ${plan.estimatedTime || "N/A"} minutes
${plan.dependencies && plan.dependencies.length > 0 ? `- **Dependencies:** ${plan.dependencies.join(", ")}` : ""}
${plan.similarPatterns && plan.similarPatterns.length > 0 ? `- **Reference Patterns:** ${plan.similarPatterns.join(", ")}` : ""}
`;
  }
}
