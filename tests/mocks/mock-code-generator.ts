/**
 * Mock code generator plugin
 *
 * Captures the previousErrors it receives and returns deterministic output.
 * Used to verify feedback loop works correctly.
 */

import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/types";

export interface MockCodeGeneratorConfig {
  /** Files to report as generated */
  generatedFiles?: string[];
  /** Whether generation succeeds or fails */
  success?: boolean;
  /** Summary text */
  summary?: string;
}

/**
 * Mock code generator that captures previousErrors for verification
 */
export class MockCodeGenerator implements ToolPlugin {
  name = "mock-code-generator";
  type: "implementer" = "implementer";

  private config: Required<MockCodeGeneratorConfig>;

  /** Captured previousErrors from last execute() call */
  public capturedPreviousErrors: Finding[] = [];
  /** Captured attemptNumber from last execute() call */
  public capturedAttemptNumber: number = 0;
  /** Full captured context from last execute() call */
  public capturedContext: ToolContext | null = null;

  constructor(config: MockCodeGeneratorConfig = {}) {
    this.config = {
      generatedFiles: config.generatedFiles || ["examples/test/src/index.ts"],
      success: config.success ?? true,
      summary: config.summary || "Mock code generation successful"
    };
  }

  estimateDuration(): number {
    return 500; // 500ms simulated generation time
  }

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "implement";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    // Capture context for verification in tests
    this.capturedContext = ctx;
    this.capturedPreviousErrors = (ctx.config?.previousErrors as Finding[]) || [];
    this.capturedAttemptNumber = (ctx.config?.attemptNumber as number) || 0;

    // Simulate async generation
    await new Promise(resolve => setTimeout(resolve, 100));

    if (!this.config.success) {
      return {
        success: false,
        output: {
          error: "Mock code generation failed",
          generator: "mock"
        },
        metrics: { duration: 100 }
      };
    }

    // Return properly structured output matching CodexCodeGeneratorPlugin
    return {
      success: true,
      output: {
        files: this.config.generatedFiles,
        summary: this.config.summary,
        notes: ["Generated via mock plugin"],
        generator: "mock"
      },
      artifacts: {
        files: this.config.generatedFiles
      },
      metrics: {
        duration: 100
      }
    };
  }

  /**
   * Reset captured state (useful for multi-test scenarios)
   */
  reset(): void {
    this.capturedPreviousErrors = [];
    this.capturedAttemptNumber = 0;
    this.capturedContext = null;
  }
}
