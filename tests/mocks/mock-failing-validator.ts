/**
 * Mock validator plugin that returns synthetic failures
 *
 * Used for deterministic testing of retry loops without LLM calls.
 * Matches the exact ToolPlugin contract to ensure metadata handling works correctly.
 */

import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/types";

export interface MockFailingValidatorConfig {
  /** Findings to return */
  findings: Finding[];
  /** Whether this validator passes or fails */
  passed: boolean;
  /** Validator name for identification */
  validatorName: string;
  /** Simulated duration in ms */
  duration?: number;
}

/**
 * Mock validator that returns deterministic findings
 */
export class MockFailingValidator implements ToolPlugin {
  name: string;
  type: "validator" = "validator";

  private config: Required<MockFailingValidatorConfig>;

  constructor(config: MockFailingValidatorConfig) {
    this.name = config.validatorName;
    this.config = {
      findings: config.findings,
      passed: config.passed,
      validatorName: config.validatorName,
      duration: config.duration ?? 0
    };
  }

  estimateDuration(): number {
    return this.config.duration;
  }

  isApplicable(ctx: ToolContext): boolean {
    // Always applicable for testing
    return true;
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    // Simulate async behavior
    if (this.config.duration > 0) {
      await new Promise(resolve => setTimeout(resolve, this.config.duration));
    }

    // Return properly structured ToolResult matching real plugin contract
    return {
      success: this.config.passed,
      validation: {
        validator: this.config.validatorName,
        passed: this.config.passed,
        findings: this.config.findings,
        suggestions: this.config.passed
          ? []
          : ["Fix the errors listed above"]
      },
      metrics: {
        duration: this.config.duration
      }
    };
  }
}

/**
 * Pre-configured mock for TypeScript compilation failures
 */
export function createMockTypeScriptValidator(findings: Finding[]): MockFailingValidator {
  return new MockFailingValidator({
    validatorName: "typescript-compiler",
    passed: false,
    findings,
    duration: 100
  });
}

/**
 * Pre-configured mock for test failures
 */
export function createMockTestValidator(findings: Finding[]): MockFailingValidator {
  return new MockFailingValidator({
    validatorName: "test-runner",
    passed: false,
    findings,
    duration: 200
  });
}

/**
 * Pre-configured mock for code review failures
 */
export function createMockCodeReviewer(findings: Finding[]): MockFailingValidator {
  return new MockFailingValidator({
    validatorName: "codex-review",
    passed: false,
    findings,
    duration: 300
  });
}

/**
 * Pre-configured mock for passing validator (no findings)
 */
export function createMockPassingValidator(validatorName: string): MockFailingValidator {
  return new MockFailingValidator({
    validatorName,
    passed: true,
    findings: [],
    duration: 50
  });
}
