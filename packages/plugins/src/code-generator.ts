/**
 * CodeGeneratorPlugin - Generates code files from implementation plans
 *
 * Takes structured plan from PlannerPlugin and produces:
 * - Complete TypeScript source files
 * - Tests with high coverage
 * - Configuration files (package.json, tsconfig.json)
 * - Documentation (README.md)
 */

import type { ToolPlugin, ToolContext, ToolResult } from "@adls/core/types";
import { claudeTextQuery } from "@adls/ai/claude";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

/**
 * Structure of a generated file
 */
export interface GeneratedFile {
  path: string;
  content: string;
}

/**
 * Structure of code generation output
 */
export interface CodeGenerationResult {
  files: GeneratedFile[];
  summary: string;
  notes?: string[];
}

/**
 * CodeGenerator configuration
 */
export interface CodeGeneratorConfig {
  /** Model to use (default: claude-sonnet-4-5) */
  model?: string;
  /** Whether to save artifacts */
  saveArtifacts?: boolean;
  /** Artifacts directory */
  artifactsDir?: string;
  /** Repository root (for writing files) */
  repoRoot?: string;
}

/**
 * CodeGeneratorPlugin generates code files from plans
 */
export class CodeGeneratorPlugin implements ToolPlugin {
  name = "code-generator";
  type: "implementer" = "implementer";

  private config: Required<CodeGeneratorConfig>;
  private systemPrompt: string;

  constructor(config: CodeGeneratorConfig = {}) {
    this.config = {
      model: config.model || "claude-sonnet-4-5-20250929",
      saveArtifacts: config.saveArtifacts ?? true,
      artifactsDir: config.artifactsDir || ".agent-loop/artifacts",
      repoRoot: config.repoRoot || process.cwd()
    };

    // Load system prompt
    const promptPath = join(__dirname, "prompts", "code-generator-system.md");
    try {
      this.systemPrompt = readFileSync(promptPath, "utf-8");
    } catch (error) {
      console.warn(`⚠️  Failed to load system prompt from ${promptPath}, using fallback`);
      this.systemPrompt = this.getFallbackSystemPrompt();
    }
  }

  estimateDuration(): number {
    return 45000; // 45 seconds for code generation
  }

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "implement";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const startTime = Date.now();

    console.log(`      💻 Generating code for issue #${ctx.issueId}...`);

    try {
      // Extract plan from context
      const planJson = ctx.config?.planJson as any;
      if (!planJson) {
        throw new Error("No planJson in context");
      }

      const issueTitle = (ctx.config?.issueTitle as string) || "Unknown Issue";
      const issueBody = (ctx.config?.issueBody as string) || "";

      // Load reference patterns if specified
      const referencePatterns = await this.loadReferencePatterns(planJson.similarPatterns || []);

      // Build user prompt
      const userPrompt = this.buildUserPrompt(issueTitle, issueBody, planJson, referencePatterns);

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
      const codeResult = this.parseJsonResponse(result.textContent);

      // Validate output schema
      this.validateOutputSchema(codeResult);

      console.log(`      ✅ Code generation successful`);
      console.log(`      📄 Files: ${codeResult.files.length}`);

      // Write files to disk
      const writtenFiles = await this.writeFiles(codeResult.files);

      console.log(`      ✅ Wrote ${writtenFiles.length} files to disk`);

      // Save artifacts if enabled
      if (this.config.saveArtifacts) {
        await this.saveArtifacts(ctx.issueId, {
          rawResponse: result.textContent,
          codeResult,
          issueTitle,
          issueBody,
          planJson
        });
      }

      const duration = Date.now() - startTime;

      return {
        success: true,
        output: {
          files: writtenFiles,
          summary: codeResult.summary,
          notes: codeResult.notes
        },
        artifacts: {
          files: this.config.saveArtifacts
            ? [`${this.config.artifactsDir}/issue-${ctx.issueId}-code.json`, ...writtenFiles]
            : writtenFiles
        },
        metrics: {
          duration,
          tokensUsed: result.tokensUsed || 0
        }
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      console.error(`      ❌ Code generation failed: ${error instanceof Error ? error.message : String(error)}`);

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
   * Load reference pattern files
   */
  private async loadReferencePatterns(patterns: string[]): Promise<Record<string, string>> {
    const references: Record<string, string> = {};

    for (const pattern of patterns) {
      try {
        // For example: "examples/sudoku-generator"
        const patternPath = join(this.config.repoRoot, pattern);

        // Load key files from the pattern (limit to most important ones)
        const filesToLoad = [
          "src/generator.ts",
          "tests/generator.test.ts",
          "package.json"
        ];

        for (const file of filesToLoad) {
          const filePath = join(patternPath, file);
          if (existsSync(filePath)) {
            const content = readFileSync(filePath, "utf-8");
            references[`${pattern}/${file}`] = content;
          }
        }

        if (Object.keys(references).length > 0) {
          console.log(`      📚 Loaded reference pattern: ${pattern} (${Object.keys(references).length} files)`);
        }
      } catch (error) {
        console.warn(`      ⚠️  Failed to load reference pattern ${pattern}: ${error}`);
      }
    }

    return references;
  }

  /**
   * Build user prompt from plan and references
   */
  private buildUserPrompt(
    title: string,
    body: string,
    planJson: any,
    referencePatterns: Record<string, string>
  ): string {
    let prompt = `# Code Generation Request

## Issue Context

**Title:** ${title}

**Description:**
${body || "(No description provided)"}

## Implementation Plan

**Summary:** ${planJson.summary}

**Steps:**
${planJson.steps.map((step: string, i: number) => `${i + 1}. ${step}`).join("\n")}

**Files to Create:**
${planJson.filesToCreate.map((file: string) => `- ${file}`).join("\n")}

${planJson.filesToModify && planJson.filesToModify.length > 0 ? `
**Files to Modify:**
${planJson.filesToModify.map((file: string) => `- ${file}`).join("\n")}
` : ""}

**Acceptance Criteria:**
${planJson.acceptanceCriteria.map((criterion: string) => `- ${criterion}`).join("\n")}

**Test Strategy:** ${planJson.testStrategy || "Standard TypeScript + test validation"}

**Complexity:** ${planJson.complexity}/10

**Estimated Time:** ${planJson.estimatedTime || "N/A"} minutes
`;

    // Add reference patterns if available
    if (Object.keys(referencePatterns).length > 0) {
      prompt += `\n## Reference Patterns\n\n`;
      prompt += `The following files are provided as reference patterns to follow:\n\n`;

      for (const [path, content] of Object.entries(referencePatterns)) {
        prompt += `### ${path}\n\`\`\`typescript\n${content}\n\`\`\`\n\n`;
      }
    }

    prompt += `\n---\n\nGenerate complete, production-ready code for all files listed in the plan. Output ONLY valid JSON following the schema specified in the system prompt.`;

    return prompt;
  }

  /**
   * Parse JSON response from Claude
   */
  private parseJsonResponse(response: string): CodeGenerationResult {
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
   * Validate output matches expected schema
   */
  private validateOutputSchema(output: any): asserts output is CodeGenerationResult {
    if (!output.files || !Array.isArray(output.files)) {
      throw new Error("Output missing 'files' array");
    }

    if (output.files.length === 0) {
      throw new Error("Output has zero files (must generate at least one file)");
    }

    for (const file of output.files) {
      if (!file.path || typeof file.path !== "string") {
        throw new Error("File missing 'path' field");
      }

      if (!file.content || typeof file.content !== "string") {
        throw new Error(`File ${file.path} missing 'content' field`);
      }

      // Check for placeholder content
      if (file.content.includes("TODO") || file.content.includes("implement this")) {
        console.warn(`      ⚠️  File ${file.path} contains TODO/placeholder content`);
      }
    }

    if (!output.summary || typeof output.summary !== "string") {
      throw new Error("Output missing 'summary' field");
    }
  }

  /**
   * Write files to disk
   */
  private async writeFiles(files: GeneratedFile[]): Promise<string[]> {
    const writtenFiles: string[] = [];

    for (const file of files) {
      try {
        const fullPath = join(this.config.repoRoot, file.path);

        // Ensure directory exists
        const dir = dirname(fullPath);
        if (!existsSync(dir)) {
          mkdirSync(dir, { recursive: true });
        }

        // Write file
        writeFileSync(fullPath, file.content, "utf-8");
        writtenFiles.push(file.path);

        console.log(`      ✏️  Wrote ${file.path} (${file.content.length} chars)`);
      } catch (error) {
        console.error(`      ❌ Failed to write ${file.path}: ${error}`);
        throw error;
      }
    }

    return writtenFiles;
  }

  /**
   * Save artifacts to disk for debugging
   */
  private async saveArtifacts(
    issueId: number,
    data: {
      rawResponse: string;
      codeResult: CodeGenerationResult;
      issueTitle: string;
      issueBody: string;
      planJson: any;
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
        planJson: data.planJson,
        codeResult: {
          files: data.codeResult.files.map(f => ({
            path: f.path,
            contentLength: f.content.length,
            preview: f.content.substring(0, 200)
          })),
          summary: data.codeResult.summary,
          notes: data.codeResult.notes
        },
        rawResponse: data.rawResponse
      };

      const artifactPath = join(this.config.artifactsDir, `issue-${issueId}-code.json`);
      writeFileSync(artifactPath, JSON.stringify(artifact, null, 2), "utf-8");

      console.log(`      💾 Saved code artifact: ${artifactPath}`);
    } catch (error) {
      console.warn(`      ⚠️  Failed to save artifacts: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Fallback system prompt if file not found
   */
  private getFallbackSystemPrompt(): string {
    return `You are a code generator. Generate complete, production-ready TypeScript code based on the implementation plan.

Output ONLY valid JSON with this schema:

{
  "files": [
    {"path": "relative/path/to/file.ts", "content": "complete file contents"}
  ],
  "summary": "Brief description",
  "notes": ["Note 1", "Note 2"]
}

Include ALL files from the plan. No placeholders or TODOs.`;
  }
}
