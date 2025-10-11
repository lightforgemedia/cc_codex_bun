/**
 * IssueQueue - State machine for autonomous issue processing
 *
 * Manages GitHub issues through the ADLS lifecycle:
 * ready → plan → implement → verify → review → integrate → done
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

/**
 * Issue lifecycle states
 */
export type IssueState =
  | "ready"      // New issue, ready for planning
  | "plan"       // Generating implementation plan
  | "implement"  // Writing code based on plan
  | "verify"     // Running tests and type checking
  | "review"     // Visual validation and code review
  | "integrate"  // Creating PR and merging
  | "done"       // Successfully completed
  | "failed"     // Failed after max retries
  | "blocked";   // Blocked by dependencies or human intervention

/**
 * Issue metadata tracked through lifecycle
 */
export interface IssueMetadata {
  /** Number of attempts at current stage */
  attempts: number;
  /** Maximum attempts before escalation */
  maxAttempts: number;
  /** Last error message */
  lastError?: string;

  // Plan stage outputs
  /** Generated implementation plan (markdown) */
  plan?: string;
  /** Structured plan object */
  planJson?: any;
  /** Files to create */
  filesToCreate?: string[];
  /** Files to modify */
  filesToModify?: string[];
  /** Acceptance criteria extracted or generated */
  acceptanceCriteria?: string[];
  /** Estimated complexity (1-10) */
  complexity?: number;
  /** Estimated time in minutes */
  estimatedTime?: number;

  // Implement stage outputs
  /** Files created or modified (paths only) */
  files?: string[];
  /** AI generator used (claude/codex) */
  generator?: string;
  /** Code generation summary */
  codeGenerationSummary?: string;
  /** Code generation notes */
  codeGenerationNotes?: string[];

  // Verify stage outputs
  /** Validation results from all validators */
  validationResults?: any[];
  /** Whether verify stage passed */
  verifyPassed?: boolean;
  /** Findings from failed verification (for retry feedback) */
  verifyFindings?: any[];

  // Review stage outputs
  /** Whether review stage passed */
  reviewPassed?: boolean;
  /** Findings from failed review (for retry feedback) */
  reviewFindings?: any[];

  // Integrate stage outputs
  /** Generated PR title */
  prTitle?: string;
  /** Generated PR body */
  prBody?: string;
  /** PR number on GitHub */
  prNumber?: number;
  /** PR URL on GitHub */
  prUrl?: string;
  /** Whether ready for PR creation */
  readyForPR?: boolean;
  /** Risk score (0-100) */
  riskScore?: number;
  /** Whether PR was auto-merged */
  autoMerged?: boolean;
  /** Reason for auto-merge decision */
  autoMergeReason?: string;
  /** Auto-merge error (if failed) */
  autoMergeError?: string;

  // Tracking
  /** Test coverage percentage (0-100) */
  coverage?: number;
  /** Cost tracking (total tokens used) */
  totalCost?: number;
  /** Timestamps for each stage transition */
  stageTimestamps?: Partial<Record<IssueState, string>>;
}

/**
 * Issue representation in the queue
 */
export interface Issue {
  /** GitHub issue number */
  id: number;
  /** Issue title */
  title: string;
  /** Issue body/description */
  body: string;
  /** Current state in lifecycle */
  state: IssueState;
  /** Priority (higher = more urgent, 0-100) */
  priority: number;
  /** GitHub labels */
  labels: string[];
  /** Assigned developer (optional) */
  assignee?: string;
  /** Issue metadata and tracking */
  metadata: IssueMetadata;
  /** When issue was added to queue */
  createdAt: string;
  /** Last update timestamp */
  updatedAt: string;
}

/**
 * Queue configuration
 */
export interface QueueConfig {
  /** Path to persistence file */
  persistencePath?: string;
  /** Maximum concurrent issues in processing */
  maxConcurrent?: number;
  /** Default max attempts per stage */
  defaultMaxAttempts?: number;
}

/**
 * IssueQueue manages autonomous issue processing
 */
export class IssueQueue {
  private issues: Map<number, Issue>;
  private config: Required<QueueConfig>;

  constructor(config: QueueConfig = {}) {
    this.issues = new Map();
    this.config = {
      persistencePath: config.persistencePath || ".agent-loop/queue-state.json",
      maxConcurrent: config.maxConcurrent || 3,
      defaultMaxAttempts: config.defaultMaxAttempts || 3
    };

    // Load existing state if available
    this.load();
  }

  /**
   * Add a new issue to the queue
   */
  addIssue(issue: Omit<Issue, "metadata" | "createdAt" | "updatedAt">): Issue {
    const now = new Date().toISOString();

    const fullIssue: Issue = {
      ...issue,
      metadata: {
        attempts: 0,
        maxAttempts: this.config.defaultMaxAttempts,
        stageTimestamps: {}
      },
      createdAt: now,
      updatedAt: now
    };

    this.issues.set(issue.id, fullIssue);
    this.save();

    return fullIssue;
  }

  /**
   * Get issue by ID
   */
  getIssue(id: number): Issue | null {
    return this.issues.get(id) || null;
  }

  /**
   * Get next issue ready for processing
   *
   * Prioritizes by:
   * 1. Higher priority value
   * 2. Fewer attempts
   * 3. Older issues first
   */
  getNext(state?: IssueState): Issue | null {
    const candidates = Array.from(this.issues.values()).filter(issue => {
      if (state) {
        return issue.state === state;
      }
      // Get issues that are "in progress" (not done/failed/blocked)
      return !["done", "failed", "blocked"].includes(issue.state);
    });

    if (candidates.length === 0) {
      return null;
    }

    // Sort by priority (desc), attempts (asc), createdAt (asc)
    candidates.sort((a, b) => {
      if (a.priority !== b.priority) {
        return b.priority - a.priority;
      }
      if (a.metadata.attempts !== b.metadata.attempts) {
        return a.metadata.attempts - b.metadata.attempts;
      }
      return a.createdAt.localeCompare(b.createdAt);
    });

    return candidates[0];
  }

  /**
   * Get all issues in a specific state
   */
  getAllByState(state: IssueState): Issue[] {
    return Array.from(this.issues.values())
      .filter(issue => issue.state === state)
      .sort((a, b) => b.priority - a.priority);
  }

  /**
   * Get count of issues in each state
   */
  getStateCounts(): Record<IssueState, number> {
    const counts: Record<string, number> = {
      ready: 0,
      plan: 0,
      implement: 0,
      verify: 0,
      review: 0,
      integrate: 0,
      done: 0,
      failed: 0,
      blocked: 0
    };

    for (const issue of this.issues.values()) {
      counts[issue.state]++;
    }

    return counts as Record<IssueState, number>;
  }

  /**
   * Update issue state with validation
   */
  updateState(
    id: number,
    newState: IssueState,
    metadata?: Partial<IssueMetadata>,
    options?: { force?: boolean }
  ): boolean {
    const issue = this.issues.get(id);
    if (!issue) {
      return false;
    }

    // Validate state transition
    if (!options?.force && !this.isValidTransition(issue.state, newState)) {
      throw new Error(`Invalid state transition: ${issue.state} → ${newState}`);
    }

    // Update state
    issue.state = newState;
    issue.updatedAt = new Date().toISOString();

    // Record timestamp for this stage
    if (!issue.metadata.stageTimestamps) {
      issue.metadata.stageTimestamps = {};
    }
    const stageTimestamps = issue.metadata.stageTimestamps;
    stageTimestamps![newState] = issue.updatedAt;

    // Update metadata if provided
    if (metadata) {
      issue.metadata = { ...issue.metadata, ...metadata };
    }

    this.save();
    return true;
  }

  /**
   * Increment attempt counter for an issue
   */
  incrementAttempts(id: number): boolean {
    const issue = this.issues.get(id);
    if (!issue) {
      return false;
    }

    issue.metadata.attempts++;
    issue.updatedAt = new Date().toISOString();

    // Check if max attempts exceeded
    if (issue.metadata.attempts >= issue.metadata.maxAttempts) {
      issue.state = "failed";
      issue.metadata.lastError = `Max attempts (${issue.metadata.maxAttempts}) exceeded`;
    }

    this.save();
    return true;
  }

  /**
   * Reset attempts counter (e.g., after successful stage completion)
   */
  resetAttempts(id: number): boolean {
    const issue = this.issues.get(id);
    if (!issue) {
      return false;
    }

    issue.metadata.attempts = 0;
    issue.updatedAt = new Date().toISOString();
    this.save();
    return true;
  }

  /**
   * Update issue metadata
   */
  updateMetadata(id: number, metadata: Partial<IssueMetadata>): boolean {
    const issue = this.issues.get(id);
    if (!issue) {
      return false;
    }

    issue.metadata = { ...issue.metadata, ...metadata };
    issue.updatedAt = new Date().toISOString();
    this.save();
    return true;
  }

  /**
   * Remove issue from queue
   */
  removeIssue(id: number): boolean {
    const result = this.issues.delete(id);
    if (result) {
      this.save();
    }
    return result;
  }

  /**
   * Get all issues
   */
  getAllIssues(): Issue[] {
    return Array.from(this.issues.values());
  }

  /**
   * Get queue size
   */
  size(): number {
    return this.issues.size;
  }

  /**
   * Clear all issues (use with caution!)
   */
  clear(): void {
    this.issues.clear();
    this.save();
  }

  /**
   * Validate state transition is allowed
   */
  private isValidTransition(from: IssueState, to: IssueState): boolean {
    // Forward progression
    const validTransitions: Record<IssueState, IssueState[]> = {
      ready: ["plan", "blocked"],
      plan: ["implement", "failed", "blocked"],
      implement: ["verify", "failed", "blocked"],
      verify: ["review", "implement", "failed", "blocked"], // Can go back to implement on failure
      review: ["integrate", "implement", "failed", "blocked"], // Can go back to implement on failure
      integrate: ["done", "failed", "blocked"],
      done: [], // Terminal state
      failed: ["ready"], // Can retry from ready
      blocked: ["ready", "plan", "implement", "verify", "review"] // Can resume from where blocked
    };

    return validTransitions[from]?.includes(to) || false;
  }

  /**
   * Load queue state from disk
   */
  private load(): void {
    try {
      if (existsSync(this.config.persistencePath)) {
        const data = readFileSync(this.config.persistencePath, "utf-8");
        const parsed = JSON.parse(data);

        // Convert array back to Map
        if (Array.isArray(parsed.issues)) {
          this.issues = new Map(parsed.issues.map((issue: Issue) => [issue.id, issue]));
        }
      }
    } catch (error) {
      console.warn(`Failed to load queue state: ${error instanceof Error ? error.message : String(error)}`);
      // Start with empty queue on load failure
      this.issues = new Map();
    }
  }

  /**
   * Save queue state to disk
   */
  private save(): void {
    try {
      // Ensure directory exists
      const dir = dirname(this.config.persistencePath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }

      // Convert Map to array for JSON serialization
      const data = {
        version: "1.0",
        savedAt: new Date().toISOString(),
        issues: Array.from(this.issues.values())
      };

      writeFileSync(this.config.persistencePath, JSON.stringify(data, null, 2), "utf-8");
    } catch (error) {
      console.error(`Failed to save queue state: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get queue statistics
   */
  getStats(): {
    total: number;
    byState: Record<IssueState, number>;
    avgAttemptsPerIssue: number;
    oldestIssue?: Issue;
    highestPriority?: Issue;
  } {
    const issues = this.getAllIssues();
    const total = issues.length;
    const byState = this.getStateCounts();

    const totalAttempts = issues.reduce((sum, issue) => sum + issue.metadata.attempts, 0);
    const avgAttemptsPerIssue = total > 0 ? totalAttempts / total : 0;

    const oldestIssue = issues.length > 0
      ? issues.reduce((oldest, issue) =>
          issue.createdAt < oldest.createdAt ? issue : oldest
        )
      : undefined;

    const highestPriority = issues.length > 0
      ? issues.reduce((highest, issue) =>
          issue.priority > highest.priority ? issue : highest
        )
      : undefined;

    return {
      total,
      byState,
      avgAttemptsPerIssue,
      oldestIssue,
      highestPriority
    };
  }
}
