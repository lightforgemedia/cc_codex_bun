/**
 * RollbackManager - Safe State Recovery for Autonomous Development
 *
 * Manages git snapshots before stage transitions and enables automatic rollback
 * when validation fails or code breaks tests.
 *
 * Key features:
 * - Git commit before each stage transition
 * - Checkpoint metadata (coverage, test counts, confidence)
 * - Auto-rollback triggers (test failures > 10%, coverage drop > 5%)
 * - Confidence scoring per checkpoint
 */

import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { IssueState } from "./types";

/**
 * Checkpoint represents a git snapshot at a specific stage
 */
export interface Checkpoint {
  /** Unique checkpoint ID */
  id: string;
  /** Issue ID this checkpoint belongs to */
  issueId: number;
  /** Stage this checkpoint was created at */
  stage: IssueState;
  /** Git commit SHA */
  commitSha: string;
  /** When checkpoint was created */
  timestamp: string;
  /** Metrics at checkpoint time */
  metrics: {
    testsPassed: number;
    testsFailed: number;
    coverage: number;  // 0-100
  };
  /** Confidence score (0-100) based on metrics */
  confidence: number;
  /** Paths to saved artifacts */
  artifacts: string[];
  /** Whether this checkpoint is still valid (not rolled back) */
  valid: boolean;
}

/**
 * Configuration for RollbackManager
 */
export interface RollbackManagerConfig {
  /** Directory to store checkpoint metadata */
  checkpointsDir?: string;
  /** Repository root */
  repoRoot?: string;
  /** Enable auto-rollback (default: true) */
  autoRollback?: boolean;
  /** Test failure threshold for auto-rollback (0-1, default: 0.1 = 10%) */
  testFailureThreshold?: number;
  /** Coverage drop threshold for auto-rollback (0-1, default: 0.05 = 5%) */
  coverageDropThreshold?: number;
}

/**
 * Result from rollback decision logic
 */
export interface RollbackDecision {
  shouldRollback: boolean;
  reason: string;
  triggerMetric?: {
    name: string;
    current: number;
    baseline: number;
    threshold: number;
  };
}

/**
 * RollbackManager manages safe state recovery
 */
export class RollbackManager {
  private config: Required<RollbackManagerConfig>;

  constructor(config: RollbackManagerConfig = {}) {
    this.config = {
      checkpointsDir: config.checkpointsDir || ".agent-loop/checkpoints",
      repoRoot: config.repoRoot || process.cwd(),
      autoRollback: config.autoRollback ?? true,
      testFailureThreshold: config.testFailureThreshold || 0.1,
      coverageDropThreshold: config.coverageDropThreshold || 0.05
    };

    // Ensure checkpoints directory exists
    if (!existsSync(this.config.checkpointsDir)) {
      mkdirSync(this.config.checkpointsDir, { recursive: true });
    }
  }

  /**
   * Create a checkpoint before a stage transition
   */
  async createCheckpoint(
    issueId: number,
    stage: IssueState,
    metrics?: Partial<Checkpoint["metrics"]>
  ): Promise<Checkpoint> {
    const timestamp = new Date().toISOString();
    const checkpointId = `checkpoint-${issueId}-${stage}-${Date.now()}`;

    // Create git commit
    const commitSha = await this.createGitSnapshot(issueId, stage);

    // Collect metrics (use provided or defaults)
    const checkpointMetrics = {
      testsPassed: metrics?.testsPassed || 0,
      testsFailed: metrics?.testsFailed || 0,
      coverage: metrics?.coverage || 0
    };

    // Calculate confidence score
    const confidence = this.calculateConfidence(checkpointMetrics);

    // Create checkpoint object
    const checkpoint: Checkpoint = {
      id: checkpointId,
      issueId,
      stage,
      commitSha,
      timestamp,
      metrics: checkpointMetrics,
      confidence,
      artifacts: [],  // TODO: Copy artifacts to checkpoint dir
      valid: true
    };

    // Save checkpoint metadata
    await this.saveCheckpoint(checkpoint);

    console.log(`   📸 Checkpoint created: ${checkpointId}`);
    console.log(`      Commit: ${commitSha.substring(0, 8)}`);
    console.log(`      Confidence: ${confidence}%`);

    return checkpoint;
  }

  /**
   * Rollback to a specific checkpoint or latest valid one
   */
  async rollback(issueId: number, checkpointId?: string): Promise<void> {
    let checkpoint: Checkpoint;

    if (checkpointId) {
      // Rollback to specific checkpoint
      checkpoint = await this.getCheckpoint(issueId, checkpointId);
      if (!checkpoint) {
        throw new Error(`Checkpoint not found: ${checkpointId}`);
      }
    } else {
      // Rollback to latest valid checkpoint
      const checkpoints = await this.getCheckpoints(issueId);
      const validCheckpoints = checkpoints.filter(cp => cp.valid);

      if (validCheckpoints.length === 0) {
        throw new Error(`No valid checkpoints found for issue #${issueId}`);
      }

      checkpoint = validCheckpoints[validCheckpoints.length - 1];
    }

    console.log(`   ⏪ Rolling back to checkpoint: ${checkpoint.id}`);
    console.log(`      Stage: ${checkpoint.stage}`);
    console.log(`      Commit: ${checkpoint.commitSha.substring(0, 8)}`);

    // Perform git reset
    await this.resetToCommit(checkpoint.commitSha);

    // Restore artifacts if available
    // TODO: Copy artifacts back from checkpoint dir

    console.log(`   ✅ Rollback complete`);
  }

  /**
   * Decide whether to rollback based on current metrics
   */
  async shouldRollback(
    issueId: number,
    currentMetrics: Checkpoint["metrics"]
  ): Promise<RollbackDecision> {
    if (!this.config.autoRollback) {
      return {
        shouldRollback: false,
        reason: "Auto-rollback disabled"
      };
    }

    // Get latest checkpoint for comparison
    const checkpoints = await this.getCheckpoints(issueId);
    if (checkpoints.length === 0) {
      return {
        shouldRollback: false,
        reason: "No baseline checkpoint to compare against"
      };
    }

    const baseline = checkpoints[checkpoints.length - 1];

    // Check test failure threshold
    const totalTests = currentMetrics.testsPassed + currentMetrics.testsFailed;
    if (totalTests > 0) {
      const failureRate = currentMetrics.testsFailed / totalTests;
      if (failureRate > this.config.testFailureThreshold) {
        return {
          shouldRollback: true,
          reason: `Test failure rate ${(failureRate * 100).toFixed(1)}% exceeds threshold ${(this.config.testFailureThreshold * 100)}%`,
          triggerMetric: {
            name: "testFailureRate",
            current: failureRate,
            baseline: baseline.metrics.testsFailed / (baseline.metrics.testsPassed + baseline.metrics.testsFailed),
            threshold: this.config.testFailureThreshold
          }
        };
      }
    }

    // TODO: Check coverage drop threshold (disabled until coverage tracking is implemented)
    // Coverage data is not currently persisted in issue.metadata.coverage, so this trigger
    // cannot fire. Either implement coverage parsing from test output or remove this trigger.
    // See: apps/agent-loop/src/orchestrator.ts lines 423, 209, 339
    // if (baseline.metrics.coverage > 0) {
    //   const coverageDrop = baseline.metrics.coverage - currentMetrics.coverage;
    //   const coverageDropRate = coverageDrop / baseline.metrics.coverage;
    //
    //   if (coverageDropRate > this.config.coverageDropThreshold) {
    //     return {
    //       shouldRollback: true,
    //       reason: `Coverage dropped ${coverageDrop.toFixed(1)}% (${(coverageDropRate * 100).toFixed(1)}%) exceeds threshold ${(this.config.coverageDropThreshold * 100)}%`,
    //       triggerMetric: {
    //         name: "coverageDrop",
    //         current: currentMetrics.coverage,
    //         baseline: baseline.metrics.coverage,
    //         threshold: this.config.coverageDropThreshold
    //       }
    //     };
    //   }
    // }

    return {
      shouldRollback: false,
      reason: "Metrics within acceptable thresholds"
    };
  }

  /**
   * Get a specific checkpoint
   */
  async getCheckpoint(issueId: number, checkpointId: string): Promise<Checkpoint | null> {
    const checkpoints = await this.getCheckpoints(issueId);
    return checkpoints.find(cp => cp.id === checkpointId) || null;
  }

  /**
   * Get all checkpoints for an issue
   */
  async getCheckpoints(issueId: number): Promise<Checkpoint[]> {
    const issueDir = join(this.config.checkpointsDir, `issue-${issueId}`);

    if (!existsSync(issueDir)) {
      return [];
    }

    const files = readdirSync(issueDir).filter(f => f.endsWith(".json"));
    const checkpoints: Checkpoint[] = [];

    for (const file of files) {
      try {
        const filePath = join(issueDir, file);
        const data = readFileSync(filePath, "utf-8");
        checkpoints.push(JSON.parse(data));
      } catch (error) {
        console.warn(`Failed to load checkpoint ${file}:`, error);
      }
    }

    // Sort by timestamp (oldest first)
    return checkpoints.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  /**
   * Clean up checkpoints for an issue (call after issue completion)
   */
  async cleanup(issueId: number): Promise<void> {
    const issueDir = join(this.config.checkpointsDir, `issue-${issueId}`);

    if (!existsSync(issueDir)) {
      return;
    }

    // Remove directory and all contents
    try {
      rmSync(issueDir, { recursive: true, force: true });
    } catch (error) {
      console.warn(`Failed to remove checkpoint directory: ${error instanceof Error ? error.message : String(error)}`);
    }

    console.log(`   🧹 Cleaned up checkpoints for issue #${issueId}`);
  }

  /**
   * Create a git snapshot (commit) for the checkpoint
   */
  private async createGitSnapshot(issueId: number, stage: IssueState): Promise<string> {
    try {
      // Add all changes
      execSync("git add -A", { cwd: this.config.repoRoot, stdio: "pipe" });

      // Create commit with bot identity (works in fresh environments)
      const commitMessage = `[ADLS Checkpoint] Issue #${issueId} - ${stage} stage\n\nAutomatic checkpoint before ${stage} stage transition.`;
      execSync(
        `git -c user.name="ADLS Bot" -c user.email="adls@localhost" commit --allow-empty -m "${commitMessage}"`,
        {
          cwd: this.config.repoRoot,
          stdio: "pipe"
        }
      );

      // Get commit SHA
      const commitSha = execSync("git rev-parse HEAD", {
        cwd: this.config.repoRoot,
        encoding: "utf-8"
      }).trim();

      return commitSha;
    } catch (error) {
      throw new Error(`Failed to create git snapshot: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Reset working directory to a specific commit
   */
  private async resetToCommit(commitSha: string): Promise<void> {
    try {
      // Hard reset to commit
      execSync(`git reset --hard ${commitSha}`, {
        cwd: this.config.repoRoot,
        stdio: "pipe"
      });

      // Clean untracked files
      execSync("git clean -fd", {
        cwd: this.config.repoRoot,
        stdio: "pipe"
      });
    } catch (error) {
      throw new Error(`Failed to reset to commit ${commitSha}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Calculate confidence score based on metrics
   */
  private calculateConfidence(metrics: Checkpoint["metrics"]): number {
    let confidence = 100;

    // Reduce confidence based on test failures
    const totalTests = metrics.testsPassed + metrics.testsFailed;
    if (totalTests > 0) {
      const failureRate = metrics.testsFailed / totalTests;
      confidence -= failureRate * 50; // Up to -50 for 100% failure rate
    }

    // Reduce confidence based on low coverage
    if (metrics.coverage < 80) {
      confidence -= (80 - metrics.coverage) * 0.5; // Up to -40 for 0% coverage
    }

    return Math.max(0, Math.min(100, Math.round(confidence)));
  }

  /**
   * Save checkpoint metadata to disk
   */
  private async saveCheckpoint(checkpoint: Checkpoint): Promise<void> {
    const issueDir = join(this.config.checkpointsDir, `issue-${checkpoint.issueId}`);

    if (!existsSync(issueDir)) {
      mkdirSync(issueDir, { recursive: true });
    }

    const filePath = join(issueDir, `${checkpoint.id}.json`);
    writeFileSync(filePath, JSON.stringify(checkpoint, null, 2), "utf-8");
  }
}
