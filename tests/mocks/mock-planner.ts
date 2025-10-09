/**
 * Mock planner plugin
 *
 * Returns deterministic plan without LLM calls.
 */

import type { ToolPlugin, ToolContext, ToolResult } from "@adls/core/types";

export interface MockPlannerConfig {
  /** Plan to return */
  plan?: {
    summary: string;
    steps: string[];
    filesToCreate: string[];
    filesToModify: string[];
    acceptanceCriteria: string[];
    complexity: number;
    estimatedTime: number;
  };
  /** Whether planning succeeds */
  success?: boolean;
}

/**
 * Mock planner that returns deterministic plans
 */
export class MockPlanner implements ToolPlugin {
  name = "mock-planner";
  type: "implementer" = "implementer";

  private config: Required<MockPlannerConfig>;

  constructor(config: MockPlannerConfig = {}) {
    this.config = {
      plan: config.plan || {
        summary: "Mock implementation plan",
        steps: ["Step 1: Create files", "Step 2: Write tests"],
        filesToCreate: ["examples/test/src/index.ts", "examples/test/tests/index.test.ts"],
        filesToModify: [],
        acceptanceCriteria: ["Code compiles", "Tests pass"],
        complexity: 3,
        estimatedTime: 30
      },
      success: config.success ?? true
    };
  }

  estimateDuration(): number {
    return 200;
  }

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "plan";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    await new Promise(resolve => setTimeout(resolve, 50));

    if (!this.config.success) {
      return {
        success: false,
        output: {
          error: "Mock plan generation failed"
        },
        metrics: { duration: 50 }
      };
    }

    return {
      success: true,
      output: this.config.plan,
      metrics: { duration: 50 }
    };
  }

  /**
   * Format plan as markdown (matches PlannerPlugin interface)
   */
  formatPlanAsMarkdown(plan: any): string {
    return `# ${plan.summary}\n\n## Steps\n${plan.steps.map((s: string) => `- ${s}`).join("\n")}`;
  }

  /**
   * Get the configured plan (for tests)
   */
  getPlan() {
    return this.config.plan;
  }
}
