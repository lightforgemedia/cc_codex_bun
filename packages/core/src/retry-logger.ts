/**
 * Structured JSON logger for retry attempts
 *
 * Logs retry events to .jsonl (JSON Lines) format for easy analysis.
 * Each line is a valid JSON object with timestamp and event data.
 */

import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type RetryEventType =
  | "stage_failure"
  | "retry_transition"
  | "max_attempts"
  | "retry_success";

export interface RetryEvent {
  /** Event timestamp */
  timestamp: string;
  /** Event type */
  type: RetryEventType;
  /** Issue ID */
  issueId: number;
  /** Current stage */
  stage: string;
  /** Attempt number */
  attempt: number;
  /** Max attempts allowed */
  maxAttempts: number;
  /** Error message (if failure) */
  error?: string;
  /** Findings counts by severity */
  findings?: {
    errors: number;
    warnings: number;
    total: number;
    sources?: {
      verify?: number;
      review?: number;
    };
  };
  /** Next state (for transitions) */
  nextState?: string;
  /** Stage duration in ms */
  duration?: number;
}

/**
 * Structured retry logger
 */
export class RetryLogger {
  private logPath: string;

  constructor(logPath: string = ".agent-loop/retry-events.jsonl") {
    this.logPath = logPath;

    // Ensure directory exists
    const dir = dirname(logPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Log a retry event
   */
  log(event: RetryEvent): void {
    const logLine = JSON.stringify({
      timestamp: event.timestamp || new Date().toISOString(),
      ...event
    }) + "\n";

    try {
      appendFileSync(this.logPath, logLine, "utf-8");
    } catch (error) {
      // Don't crash if logging fails, just warn
      console.warn(`⚠️  Failed to write retry log: ${error}`);
    }
  }

  /**
   * Log a stage failure
   */
  logStageFailure(params: {
    issueId: number;
    stage: string;
    attempt: number;
    maxAttempts: number;
    error: string;
    verifyFindings?: any[];
    reviewFindings?: any[];
    duration?: number;
  }): void {
    const verifyErrors = (params.verifyFindings || []).filter((f: any) => f.severity === "error").length;
    const reviewErrors = (params.reviewFindings || []).filter((f: any) => f.severity === "error").length;
    const totalFindings = (params.verifyFindings || []).length + (params.reviewFindings || []).length;
    const totalErrors = verifyErrors + reviewErrors;
    const totalWarnings = totalFindings - totalErrors;

    this.log({
      timestamp: new Date().toISOString(),
      type: "stage_failure",
      issueId: params.issueId,
      stage: params.stage,
      attempt: params.attempt,
      maxAttempts: params.maxAttempts,
      error: params.error,
      findings: {
        errors: totalErrors,
        warnings: totalWarnings,
        total: totalFindings,
        sources: {
          verify: (params.verifyFindings || []).length,
          review: (params.reviewFindings || []).length
        }
      },
      duration: params.duration
    });
  }

  /**
   * Log a retry transition
   */
  logRetryTransition(params: {
    issueId: number;
    fromState: string;
    toState: string;
    attempt: number;
    maxAttempts: number;
    verifyFindings?: any[];
    reviewFindings?: any[];
  }): void {
    const verifyErrors = (params.verifyFindings || []).filter((f: any) => f.severity === "error").length;
    const reviewErrors = (params.reviewFindings || []).filter((f: any) => f.severity === "error").length;

    this.log({
      timestamp: new Date().toISOString(),
      type: "retry_transition",
      issueId: params.issueId,
      stage: params.fromState,
      attempt: params.attempt,
      maxAttempts: params.maxAttempts,
      nextState: params.toState,
      findings: verifyErrors + reviewErrors > 0 ? {
        errors: verifyErrors + reviewErrors,
        warnings: 0, // Only count errors for retry transitions
        total: verifyErrors + reviewErrors,
        sources: {
          verify: verifyErrors,
          review: reviewErrors
        }
      } : undefined
    });
  }

  /**
   * Log max attempts exceeded
   */
  logMaxAttempts(params: {
    issueId: number;
    stage: string;
    attempts: number;
    maxAttempts: number;
  }): void {
    this.log({
      timestamp: new Date().toISOString(),
      type: "max_attempts",
      issueId: params.issueId,
      stage: params.stage,
      attempt: params.attempts,
      maxAttempts: params.maxAttempts,
      error: `Max attempts (${params.maxAttempts}) exceeded`
    });
  }

  /**
   * Log successful retry (passed after previous failures)
   */
  logRetrySuccess(params: {
    issueId: number;
    stage: string;
    attemptNumber: number;
    duration?: number;
  }): void {
    this.log({
      timestamp: new Date().toISOString(),
      type: "retry_success",
      issueId: params.issueId,
      stage: params.stage,
      attempt: params.attemptNumber,
      maxAttempts: 3, // Not critical for success events
      duration: params.duration
    });
  }
}

/**
 * Global retry logger instance
 */
export const retryLogger = new RetryLogger();
