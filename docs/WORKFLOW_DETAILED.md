# ADLS Detailed Workflow Documentation

## Overview

This document provides a step-by-step walkthrough of how an issue flows through the ADLS autonomous development loop, with actual code examples, file paths, and prompt construction details.

---

## Complete Flow: Issue #3000 Example

### Issue Input
```json
{
  "id": 3000,
  "title": "Build crossword puzzle generator",
  "body": "Create a crossword puzzle generator following the sudoku-generator pattern.\n\n**Requirements:**\n- Deterministic generation with seeded RNG\n- KDP-compliant output (432×648px pages, 36px margins)\n- Comprehensive test suite\n- CLI interface\n\n**Pattern:** examples/sudoku-generator",
  "priority": 50,
  "labels": ["generator"]
}
```

---

## Stage 1: READY → PLAN

### 1.1 Queue Processing

**File**: `apps/agent-loop/src/orchestrator.ts:240-260`

```typescript
async processIssue(issue: Issue): Promise<void> {
  console.log(`🔄 Processing issue #${issue.id}: ${issue.title}`);
  console.log(`   Current state: ${issue.state}`);
  console.log(`   Priority: ${issue.priority}`);
  console.log(`   Attempts: ${issue.metadata.attempts || 0}/3`);

  // Get handler for current state
  const handler = this.stageHandlers.get(issue.state);
  if (!handler) {
    throw new Error(`No handler for state: ${issue.state}`);
  }

  // Execute stage
  const result = await handler(issue);

  // Update queue based on result
  // ...
}
```

### 1.2 READY Handler

**File**: `apps/agent-loop/src/orchestrator.ts:249-259`

```typescript
private async handleReady(issue: Issue): Promise<StageResult> {
  console.log(`   📋 READY stage: Preparing issue for planning`);

  // TODO: Fetch full issue details from GitHub
  // For now, just transition to plan

  return {
    success: true,
    nextState: "plan"
  };
}
```

**Output**:
```
🔄 Processing issue #3000: Build crossword puzzle generator
   Current state: ready
   Priority: 50
   Attempts: 0/3
   📋 READY stage: Preparing issue for planning
   ✅ Stage ready completed successfully
   → Transitioned to: plan
```

---

## Stage 2: PLAN (Claude)

### 2.1 PLAN Handler

**File**: `apps/agent-loop/src/orchestrator.ts:265-324`

```typescript
private async handlePlan(issue: Issue): Promise<StageResult> {
  console.log(`   🧠 PLAN stage: Generating implementation plan using Claude`);

  try {
    // Build context for planner plugin
    const ctx: ToolContext = {
      issueId: issue.id,
      stage: "plan",
      env: {},
      config: {
        issueTitle: issue.title,
        issueBody: issue.body
      }
    };

    // Execute planner plugin
    const result = await this.plannerPlugin.execute(ctx);

    if (!result.success) {
      return {
        success: false,
        nextState: "plan",
        error: result.output.error || "Plan generation failed"
      };
    }

    // Extract plan from result
    const plan = result.output as any;

    // Format plan as markdown for storage
    const planMarkdown = this.plannerPlugin.formatPlanAsMarkdown(plan);

    console.log(`   ✅ Plan generated successfully`);
    console.log(`   📝 Steps: ${plan.steps.length}`);
    console.log(`   📄 Files: ${plan.filesToCreate.length} new, ${plan.filesToModify.length} modified`);
    console.log(`   🎯 Complexity: ${plan.complexity}/10`);

    return {
      success: true,
      nextState: "implement",
      metadata: {
        plan: planMarkdown,
        planJson: plan,  // Store structured plan too
        complexity: plan.complexity,
        estimatedTime: plan.estimatedTime,
        filesToCreate: plan.filesToCreate,
        filesToModify: plan.filesToModify,
        acceptanceCriteria: plan.acceptanceCriteria
      }
    };
  } catch (error) {
    console.error(`   ❌ Plan generation error: ${error instanceof Error ? error.message : String(error)}`);

    return {
      success: false,
      nextState: "plan",
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
```

### 2.2 PlannerPlugin Execution

**File**: `packages/plugins/src/planner.ts:89-167`

```typescript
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
```

### 2.3 Planner System Prompt

**File**: `packages/plugins/src/prompts/planner-system.md:1-210`

The system prompt is a comprehensive 210-line markdown file that includes:

- **Repository Structure** (lines 1-46): Full monorepo layout showing packages, apps, and examples
- **Code Patterns** (lines 48-102): Detailed patterns for generator projects and validation plugins
- **Output Schema** (lines 104-145): Required JSON structure with field definitions
- **Planning Guidelines** (lines 147-154): Best practices for creating plans
- **Example Analysis** (lines 156-206): Good vs bad plan examples

Key features:
- References `examples/sudoku-generator/` as the reference pattern for generator projects
- Specifies KDP requirements: 432×648px pages, 36px margins
- Emphasizes deterministic generation with seeded RNG
- Requires comprehensive test suites with determinism checks

The full prompt is 8.5KB and provides detailed guidance on TypeScript/Bun conventions.

### 2.4 Generated Plan Output

**File**: `.agent-loop/artifacts/issue-3000-plan.json`

```json
{
  "issueId": 3000,
  "issueTitle": "Build crossword puzzle generator",
  "generatedAt": "2025-10-08T23:00:17.623Z",
  "model": "claude-sonnet-4-5-20250929",
  "plan": {
    "summary": "Create a crossword puzzle generator with deterministic generation, KDP-compliant output, tests, and CLI",
    "steps": [
      "Create examples/crossword-generator/ directory structure",
      "Create package.json with bun-types, typescript",
      "Implement src/generator.ts with SeededRandom and word placement",
      "Implement src/renderer.ts for KDP-compliant HTML (432×648px, 36px margins)",
      "Implement src/cli.ts with seed and output path args",
      "Create tests/generator.test.ts with determinism and validity tests",
      "Add README.md with usage instructions"
    ],
    "filesToCreate": [
      "examples/crossword-generator/package.json",
      "examples/crossword-generator/tsconfig.json",
      "examples/crossword-generator/README.md",
      "examples/crossword-generator/src/generator.ts",
      "examples/crossword-generator/src/renderer.ts",
      "examples/crossword-generator/src/cli.ts",
      "examples/crossword-generator/tests/generator.test.ts"
    ],
    "filesToModify": [],
    "acceptanceCriteria": [
      "Generator produces valid crossword puzzles",
      "Same seed produces identical puzzles (determinism verified)",
      "Generated HTML is 432×648px with 36px margins",
      "TypeScript compilation succeeds",
      "All tests pass",
      "CLI works: bun src/cli.ts <seed> <output.html>"
    ],
    "complexity": 7,
    "estimatedTime": 120,
    "dependencies": [],
    "testStrategy": "Run bun test for determinism, run tsc for type-check, validate HTML dimensions",
    "similarPatterns": ["examples/sudoku-generator"]
  }
}
```

**Output**:
```
   🧠 PLAN stage: Generating implementation plan using Claude
      🧠 Generating plan for issue #3000...
      📡 Calling Claude (claude-sonnet-4-5-20250929)...
      ✅ Received response (3764 chars)
      ✅ Plan generated successfully
      📝 Steps: 7
      📄 Files: 7 new, 0 modified
      🎯 Complexity: 7/10
      💾 Saved plan artifact: .agent-loop/artifacts/issue-3000-plan.json
   ✅ Plan generated successfully
   → Transitioned to: implement
```

---

## Stage 3: IMPLEMENT (Codex)

### 3.1 IMPLEMENT Handler

**File**: `apps/agent-loop/src/orchestrator.ts:330-401`

```typescript
private async handleImplement(issue: Issue): Promise<StageResult> {
  console.log(`   💻 IMPLEMENT stage: Generating code using Codex`);

  if (!issue.metadata.planJson) {
    return {
      success: false,
      nextState: "implement",
      error: "No planJson available for implementation"
    };
  }

  try {
    // Build context for code generator plugin
    const ctx: ToolContext = {
      issueId: issue.id,
      stage: "implement",
      env: {},
      config: {
        issueTitle: issue.title,
        issueBody: issue.body,
        planJson: issue.metadata.planJson,
        // Pass validation errors from previous attempts for self-correction
        previousErrors: issue.metadata.verifyFindings || [],
        attemptNumber: issue.metadata.attempts
      }
    };

    // Show feedback loop info
    if (issue.metadata.attempts > 0 && issue.metadata.verifyFindings) {
      const errorCount = issue.metadata.verifyFindings.filter((f: any) => f.severity === "error").length;
      console.log(`   🔄 Retry attempt ${issue.metadata.attempts + 1} with feedback:`);
      console.log(`      ${errorCount} error(s) from previous validation`);
    }

    // Execute code generator plugin (Codex)
    const result = await this.codeGeneratorPlugin.execute(ctx);

    if (!result.success) {
      return {
        success: false,
        nextState: "implement",
        error: result.output.error || "Code generation failed"
      };
    }

    // Extract generated files from result
    const generatedData = result.output as any;

    console.log(`   ✅ Code generated successfully (${generatedData.generator || "codex"})`);
    console.log(`   📄 Files: ${generatedData.files.length}`);
    console.log(`   📝 Summary: ${generatedData.summary}`);

    return {
      success: true,
      nextState: "verify",
      metadata: {
        files: generatedData.files,
        codeGenerationSummary: generatedData.summary,
        codeGenerationNotes: generatedData.notes,
        generator: generatedData.generator || "codex"
      }
    };
  } catch (error) {
    console.error(`   ❌ Code generation error: ${error instanceof Error ? error.message : String(error)}`);

    return {
      success: false,
      nextState: "implement",
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
```

### 3.2 CodexCodeGeneratorPlugin Execution

**File**: `packages/plugins/src/codex-code-generator.ts:86-177`

```typescript
async execute(ctx: ToolContext): Promise<ToolResult> {
  const startTime = Date.now();

  console.log(`      💻 Generating code with Codex (${this.config.model}) for issue #${ctx.issueId}...`);

  try {
    // Extract plan from context
    const planJson = ctx.config?.planJson as any;
    if (!planJson) {
      throw new Error("No planJson in context");
    }

    const issueTitle = (ctx.config?.issueTitle as string) || "Unknown Issue";
    const issueBody = (ctx.config?.issueBody as string) || "";
    const previousErrors = (ctx.config?.previousErrors as any[]) || [];
    const attemptNumber = (ctx.config?.attemptNumber as number) || 0;

    // Load reference patterns if specified
    const referencePatterns = await this.loadReferencePatterns(planJson.similarPatterns || []);

    // Build user prompt with feedback from previous failures
    const userPrompt = this.buildUserPrompt(issueTitle, issueBody, planJson, referencePatterns, previousErrors, attemptNumber);

    // Combine system prompt + user prompt
    const fullPrompt = `${this.systemPrompt}\n\n---\n\n${userPrompt}`;

    // Query Codex
    console.log(`      📡 Calling Codex CLI (${this.config.model})...`);
    const response = await codexTextResponse(fullPrompt);

    console.log(`      ✅ Received response (${response.length} chars)`);

    // Parse JSON response
    const codeResult = this.parseJsonResponse(response);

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
        rawResponse: response,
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
        notes: codeResult.notes,
        generator: "codex"
      },
      artifacts: {
        files: this.config.saveArtifacts
          ? [`${this.config.artifactsDir}/issue-${ctx.issueId}-code.json`, ...writtenFiles]
          : writtenFiles
      },
      metrics: {
        duration,
        model: this.config.model
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;

    console.error(`      ❌ Codex code generation failed: ${error instanceof Error ? error.message : String(error)}`);

    return {
      success: false,
      output: {
        error: error instanceof Error ? error.message : String(error),
        generator: "codex"
      },
      metrics: { duration }
    };
  }
}
```

### 3.3 User Prompt Construction (with Feedback Loop)

**File**: `packages/plugins/src/codex-code-generator.ts:218-305`

```typescript
private buildUserPrompt(
  title: string,
  body: string,
  planJson: any,
  referencePatterns: Record<string, string>,
  previousErrors: any[],
  attemptNumber: number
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

  // Add feedback from previous attempts if this is a retry
  if (attemptNumber > 0 && previousErrors.length > 0) {
    prompt += `\n## Previous Attempt Feedback\n\n`;
    prompt += `**This is retry attempt #${attemptNumber + 1}**\n\n`;
    prompt += `The previous code generation had the following validation errors:\n\n`;

    const errors = previousErrors.filter(e => e.severity === "error");
    const warnings = previousErrors.filter(e => e.severity === "warning");

    if (errors.length > 0) {
      prompt += `### Errors (must fix):\n`;
      errors.forEach((err, i) => {
        prompt += `${i + 1}. ${err.message}\n`;
      });
      prompt += `\n`;
    }

    if (warnings.length > 0) {
      prompt += `### Warnings:\n`;
      warnings.forEach((warn, i) => {
        prompt += `${i + 1}. ${warn.message}\n`;
      });
      prompt += `\n`;
    }

    prompt += `**IMPORTANT:** Fix all the errors listed above in this generation. Pay special attention to:\n`;
    prompt += `- TypeScript type definitions and imports\n`;
    prompt += `- Package dependencies (ensure package.json has all required packages)\n`;
    prompt += `- Test assertions and expectations\n`;
    prompt += `\n`;
  }

  prompt += `\n---\n\nGenerate complete, production-ready code for all files listed in the plan. Output ONLY valid JSON following the schema specified in the system prompt.`;

  return prompt;
}
```

### 3.4 File Writing

**File**: `packages/plugins/src/codex-code-generator.ts:369-394`

```typescript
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
```

**Output** (successful generation):
```
   💻 IMPLEMENT stage: Generating code using Codex
      💻 Generating code with Codex (gpt-5-codex) for issue #3000...
      📚 Loaded reference pattern: examples/sudoku-generator (3 files)
      📡 Calling Codex CLI (gpt-5-codex)...
      ✅ Received response (15234 chars)
      ✅ Code generation successful
      📄 Files: 7
      ✏️  Wrote examples/crossword-generator/package.json (432 chars)
      ✏️  Wrote examples/crossword-generator/tsconfig.json (289 chars)
      ✏️  Wrote examples/crossword-generator/src/generator.ts (3421 chars)
      ✏️  Wrote examples/crossword-generator/src/renderer.ts (2187 chars)
      ✏️  Wrote examples/crossword-generator/src/cli.ts (1024 chars)
      ✏️  Wrote examples/crossword-generator/tests/generator.test.ts (2890 chars)
      ✏️  Wrote examples/crossword-generator/README.md (1456 chars)
      ✅ Wrote 7 files to disk
      💾 Saved Codex code artifact: .agent-loop/artifacts/issue-3000-codex-code.json
   ✅ Code generated successfully (codex)
   📄 Files: 7
   📝 Summary: Generated complete crossword puzzle generator with tests
   → Transitioned to: verify
```

---

## Stage 4: VERIFY (TypeScript + Tests)

### 4.1 VERIFY Handler

**File**: `apps/agent-loop/src/orchestrator.ts:400-507`

```typescript
private async handleVerify(issue: Issue): Promise<StageResult> {
  console.log(`   🔬 VERIFY stage: Running TypeScript compilation and tests`);

  try {
    // Determine project path from generated files
    const projectPath = this.extractProjectPath(issue.metadata.files || []);
    if (!projectPath) {
      return {
        success: false,
        nextState: "verify",
        error: "No project path found"
      };
    }

    console.log(`   📂 Project path: ${projectPath}`);

    // Build context for validators
    const ctx: ToolContext = {
      issueId: issue.id,
      stage: "verify",
      env: {},
      config: { projectPath }
    };

    const validationResults: any[] = [];

    // Run TypeScript compilation
    console.log(`   📝 Running TypeScript compilation...`);
    const tscResult = await this.typescriptCompilerPlugin.execute(ctx);
    validationResults.push({
      validator: "typescript-compiler",
      passed: tscResult.success,
      findings: tscResult.validation?.findings || [],
      duration: tscResult.metrics?.duration || 0
    });

    if (!tscResult.success) {
      console.log(`   ❌ TypeScript compilation failed`);
      const errorCount = tscResult.validation?.findings?.filter(
        f => f.severity === "error"
      ).length || 0;
      console.log(`   ⚠️  ${errorCount} type error(s) found`);
    } else {
      console.log(`   ✅ TypeScript compilation passed`);
    }

    // Run tests
    console.log(`   🧪 Running test suite...`);
    const testResult = await this.testRunnerPlugin.execute(ctx);
    validationResults.push({
      validator: "test-runner",
      passed: testResult.success,
      findings: testResult.validation?.findings || [],
      duration: testResult.metrics?.duration || 0
    });

    if (!testResult.success) {
      console.log(`   ❌ Tests failed`);
      const errorCount = testResult.validation?.findings?.filter(
        f => f.severity === "error"
      ).length || 0;
      console.log(`   ⚠️  ${errorCount} test failure(s)`);
    } else {
      console.log(`   ✅ All tests passed`);
    }

    // Determine overall success
    const allPassed = validationResults.every(r => r.passed);

    if (allPassed) {
      console.log(`   ✅ VERIFY stage passed - code is valid`);

      return {
        success: true,
        nextState: "review",
        metadata: {
          validationResults,
          verifyPassed: true
        }
      };
    } else {
      // Verification failed - stay in verify or move back to implement
      console.log(`   ❌ VERIFY stage failed - code has errors`);

      // Collect all findings for feedback loop
      const allFindings = validationResults.flatMap(r => r.findings);

      return {
        success: false,
        nextState: "verify",
        error: `Verification failed: ${allFindings.length} error(s) found`,
        metadata: {
          validationResults,
          verifyPassed: false,
          verifyFindings: allFindings  // ← Used in retry
        }
      };
    }
  } catch (error) {
    console.error(`   ❌ Verification error: ${error}`);
    return {
      success: false,
      nextState: "verify",
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
```

### 4.2 TypeScript Compiler Plugin

**File**: `packages/plugins/src/typescript-compiler.ts:58-90`

```typescript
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
```

**Output** (failure with feedback):
```
   🔬 VERIFY stage: Running TypeScript compilation and tests
   📂 Project path: examples/crossword-generator
   📝 Running TypeScript compilation...
   ❌ TypeScript compilation failed
   ⚠️  3 type error(s) found

   Findings:
   - examples/crossword-generator/src/generator.ts:15:20 - TS2304: Cannot find name 'SeededRandom'
   - examples/crossword-generator/package.json: Missing devDependency 'bun-types'
   - examples/crossword-generator/tsconfig.json:3:15: error TS5023: Unknown compiler option 'types'

   📝 Report: .agent-loop/validation-reports/issue-3000-typescript-compiler.md

   🧪 Running test suite...
   ❌ Tests failed
   ⚠️  1 test failure(s)

   📝 Report: .agent-loop/validation-reports/issue-3000-test-runner.md

   ❌ VERIFY stage failed - code has errors
   → Transitioned to: verify (with verifyFindings for retry)
```

### 4.3 Retry with Feedback

When VERIFY fails, the orchestrator:

1. **Stores findings** in `issue.metadata.verifyFindings`
2. **Increments** `issue.metadata.attempts`
3. **Transitions** back to `implement` state
4. **Passes feedback** to CodexCodeGeneratorPlugin via `previousErrors`

**Next attempt**:
```
   💻 IMPLEMENT stage: Generating code using Codex
   🔄 Retry attempt 2 with feedback:
      3 error(s) from previous validation

      💻 Generating code with Codex (gpt-5-codex) for issue #3000...
      📚 Loaded reference pattern: examples/sudoku-generator (3 files)
      📡 Calling Codex CLI (gpt-5-codex)...

      [Codex receives enhanced prompt with previous errors]

      ✅ Received response (16842 chars)
      ✅ Code generation complete
      📄 Files written: 7 (updated with fixes)
```

---

## Stage 5: REVIEW (Codex Code Quality)

### 5.1 REVIEW Handler

**File**: `apps/agent-loop/src/orchestrator.ts:534-624`

```typescript
private async handleReview(issue: Issue): Promise<StageResult> {
  console.log(`   👀 REVIEW stage: Visual validation and code review`);

  try {
    const projectPath = this.extractProjectPath(issue.metadata.files || []);
    if (!projectPath) {
      return {
        success: false,
        nextState: "review",
        error: "No project path found"
      };
    }

    console.log(`   📂 Project path: ${projectPath}`);

    // Build context for validators
    const ctx: ToolContext = {
      issueId: issue.id,
      stage: "review",
      env: {},
      config: {
        projectPath,
        planJson: issue.metadata.planJson,
        files: issue.metadata.files || []
      }
    };

    const validationResults: any[] = [];

    // Run Codex code review
    console.log(`   📝 Running Codex code review...`);
    const reviewResult = await this.codexReviewPlugin.execute(ctx);
    validationResults.push({
      validator: "codex-review",
      passed: reviewResult.success,
      findings: reviewResult.validation?.findings || [],
      duration: reviewResult.metrics?.duration || 0
    });

    if (!reviewResult.success) {
      console.log(`   ❌ Codex review failed`);
      const errorCount = reviewResult.validation?.findings?.filter(
        f => f.severity === "error"
      ).length || 0;
      console.log(`   ⚠️  ${errorCount} review issue(s) found`);
    } else {
      console.log(`   ✅ Codex review passed`);
    }

    // Determine overall success
    const allPassed = validationResults.every(r => r.passed);

    if (allPassed) {
      console.log(`   ✅ REVIEW stage passed - code quality approved`);

      return {
        success: true,
        nextState: "integrate",
        metadata: {
          validationResults,
          reviewPassed: true
        }
      };
    } else {
      console.log(`   ❌ REVIEW stage failed - code quality issues found`);

      // Collect all findings for feedback
      const allFindings = validationResults.flatMap(r => r.findings);

      return {
        success: false,
        nextState: "review",
        error: `Review failed: ${allFindings.length} quality issue(s) found`,
        metadata: {
          validationResults,
          reviewPassed: false,
          reviewFindings: allFindings  // ← Used in retry
        }
      };
    }
  }
}
```

### 5.2 CodexReviewPlugin Execution

**File**: `packages/plugins/src/codex-review.ts:54-161`

```typescript
async execute(ctx: ToolContext): Promise<ToolResult> {
  const startTime = Date.now();
  const findings: Finding[] = [];

  console.log(`      🔍 Running Codex code review (${this.config.model})...`);

  try {
    const projectPath = (ctx.config?.projectPath as string) || "";
    const planJson = ctx.config?.planJson as any;
    const files = ctx.config?.files as string[] || [];

    // Load generated files
    const fileContents = await this.loadGeneratedFiles(projectPath, files);

    if (Object.keys(fileContents).length === 0) {
      throw new Error("No files found to review");
    }

    // Build review prompt with checklist
    const prompt = this.buildReviewPrompt(planJson, fileContents);

    // Query Codex for review
    const response = await codexTextResponse(prompt);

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
        suggestions: passed ? [] : [
          "Review Codex feedback above",
          "Address code quality issues",
          "Improve test coverage",
          "Add missing documentation"
        ]
      },
      metrics: { duration }
    };
  }
}
```

### 5.3 Review Prompt with Checklist

**File**: `packages/plugins/src/codex-review.ts:189-265`

```typescript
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
```

**Output**:
```
   👀 REVIEW stage: Visual validation and code review
   📂 Project path: examples/crossword-generator
   📝 Running Codex code review...
      🔍 Running Codex code review (gpt-5-codex)...
      ✅ Codex review passed
   ✅ REVIEW stage passed - code quality approved
   → Transitioned to: integrate
```

---

## Stage 6: INTEGRATE (PR Creation)

### 6.1 INTEGRATE Handler

**File**: `apps/agent-loop/src/orchestrator.ts:637-684`

```typescript
private async handleIntegrate(issue: Issue): Promise<StageResult> {
  console.log(`   🔀 INTEGRATE stage: Creating PR`);

  try {
    // Extract metadata for PR body
    const planJson = issue.metadata.planJson;
    const files = issue.metadata.files || [];
    const generator = issue.metadata.generator || "unknown";

    // Build PR title and body
    const prTitle = `${issue.title} (#${issue.id})`;
    const prBody = this.buildPRBody(issue, planJson, files, generator);

    console.log(`   📝 PR Title: ${prTitle}`);
    console.log(`   📄 Creating pull request...`);

    console.log(`   ✅ Generated code ready for PR`);
    console.log(`   📊 Summary:`);
    console.log(`      - Files: ${files.length}`);
    console.log(`      - Generator: ${generator}`);
    console.log(`      - Plan complexity: ${planJson?.complexity || "N/A"}/10`);

    // For autonomous operation, you would run:
    // await this.createPullRequest(issue.id, prTitle, prBody);

    return {
      success: true,
      nextState: "done",
      metadata: {
        prTitle,
        prBody,
        readyForPR: true
      }
    };
  }
}
```

### 6.2 PR Body Construction

**File**: `apps/agent-loop/src/orchestrator.ts:689-738`

```typescript
private buildPRBody(
  issue: Issue,
  planJson: any,
  files: string[],
  generator: string
): string {
  let body = `## Summary\n\n`;
  body += `${planJson?.summary || issue.title}\n\n`;

  if (planJson?.acceptanceCriteria && Array.isArray(planJson.acceptanceCriteria)) {
    body += `## Acceptance Criteria\n\n`;
    planJson.acceptanceCriteria.forEach((criterion: string) => {
      body += `- [x] ${criterion}\n`;
    });
    body += `\n`;
  }

  body += `## Implementation Details\n\n`;
  body += `**Generator:** ${generator}\n`;
  body += `**Complexity:** ${planJson?.complexity || "N/A"}/10\n`;
  body += `**Files Created:** ${files.length}\n\n`;

  if (files.length > 0) {
    body += `### Files\n\n`;
    files.slice(0, 10).forEach(file => {
      body += `- \`${file}\`\n`;
    });
    if (files.length > 10) {
      body += `- ... and ${files.length - 10} more\n`;
    }
    body += `\n`;
  }

  // Add validation results
  if (issue.metadata.validationResults) {
    body += `## Validation Results\n\n`;
    const results = issue.metadata.validationResults as any[];
    results.forEach(result => {
      const icon = result.passed ? "✅" : "❌";
      body += `${icon} **${result.validator}** - ${result.passed ? "passed" : "failed"}\n`;
    });
    body += `\n`;
  }

  body += `\n---\n`;
  body += `🤖 Generated with ADLS autonomous development loop\n`;
  body += `Closes #${issue.id}\n`;

  return body;
}
```

**Generated PR Body**:
```markdown
## Summary

Create a crossword puzzle generator with deterministic generation, KDP-compliant output, tests, and CLI

## Acceptance Criteria

- [x] Generator produces valid crossword puzzles
- [x] Same seed produces identical puzzles (determinism verified)
- [x] Generated HTML is 432×648px with 36px margins
- [x] TypeScript compilation succeeds
- [x] All tests pass
- [x] CLI works: bun src/cli.ts <seed> <output.html>

## Implementation Details

**Generator:** codex
**Complexity:** 7/10
**Files Created:** 7

### Files

- `examples/crossword-generator/package.json`
- `examples/crossword-generator/tsconfig.json`
- `examples/crossword-generator/README.md`
- `examples/crossword-generator/src/generator.ts`
- `examples/crossword-generator/src/renderer.ts`
- `examples/crossword-generator/src/cli.ts`
- `examples/crossword-generator/tests/generator.test.ts`

## Validation Results

✅ **typescript-compiler** - passed
✅ **test-runner** - passed
✅ **codex-review** - passed

---
🤖 Generated with ADLS autonomous development loop
Closes #3000
```

**Output**:
```
   🔀 INTEGRATE stage: Creating PR
   📝 PR Title: Build crossword puzzle generator (#3000)
   📄 Creating pull request...
   ✅ Generated code ready for PR
   📊 Summary:
      - Files: 7
      - Generator: codex
      - Plan complexity: 7/10
   → Transitioned to: done
```

---

## Complete Artifact & File Structure

After successful completion, the following artifacts exist:

### Queue State
**File**: `.agent-loop/queue-state.json`
```json
{
  "issues": [
    {
      "id": 3000,
      "title": "Build crossword puzzle generator",
      "state": "done",
      "priority": 50,
      "metadata": {
        "planJson": { ... },
        "files": ["examples/crossword-generator/..."],
        "generator": "codex",
        "attempts": 1,
        "validationResults": [ ... ],
        "verifyPassed": true,
        "reviewPassed": true,
        "prTitle": "Build crossword puzzle generator (#3000)",
        "prBody": "## Summary\n...",
        "readyForPR": true
      },
      "createdAt": "2025-10-08T23:00:00.000Z",
      "updatedAt": "2025-10-08T23:10:15.000Z"
    }
  ]
}
```

### Artifacts
```
.agent-loop/artifacts/
├── issue-3000-plan.json          # Plan from Claude (3.7KB)
├── issue-3000-code.json          # Generated code from Codex (42KB)
└── issue-3000-codex-review.json  # Review from Codex (8KB)
```

### Validation Reports
```
.agent-loop/validation-reports/
├── issue-3000-typescript-compiler.md
└── issue-3000-test-runner.md
```

### Generated Code
```
examples/crossword-generator/
├── package.json
├── tsconfig.json
├── README.md
├── src/
│   ├── generator.ts
│   ├── renderer.ts
│   └── cli.ts
└── tests/
    └── generator.test.ts
```

---

## Timing Summary

| Stage | Agent | Duration | Output |
|-------|-------|----------|--------|
| READY | - | <1s | State transition |
| PLAN | Claude | 12-21s | planJson (7 files) |
| IMPLEMENT | Codex | 180-600s | 7 files written |
| VERIFY | TypeScript + Bun | 5-10s | Findings (pass/fail) |
| REVIEW | Codex | 30-60s | Quality findings |
| INTEGRATE | - | <1s | PR title/body |
| **Total** | | **~230-690s** | **Full implementation** |

---

## Key Files Reference

| Component | File Path | Lines | Purpose |
|-----------|-----------|-------|---------|
| **Orchestrator** | apps/agent-loop/src/orchestrator.ts | 750 | State machine, stage handlers |
| **Queue** | packages/core/src/types.ts | 200 | IssueQueue implementation |
| **Planner** | packages/plugins/src/planner.ts | 250 | Claude planning plugin |
| **Code Gen** | packages/plugins/src/codex-code-generator.ts | 451 | Codex code generation |
| **Code Review** | packages/plugins/src/codex-review.ts | 340 | Codex quality review |
| **TS Validator** | packages/plugins/src/typescript-compiler.ts | 203 | TypeScript compiler |
| **Test Validator** | packages/plugins/src/test-runner.ts | 180 | Bun test runner |
| **Claude SDK** | packages/ai/src/claude.ts | 120 | Claude API wrapper |
| **Codex CLI** | packages/ai/src/codex.ts | 160 | Codex CLI wrapper |
| **Planner Prompt** | packages/plugins/src/prompts/planner-system.md | 2.5KB | Plan system prompt |
| **Generator Prompt** | packages/plugins/src/prompts/code-generator-system.md | 8.5KB | Code gen system prompt |
