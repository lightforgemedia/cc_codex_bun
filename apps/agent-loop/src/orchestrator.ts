#!/usr/bin/env bun

/**
 * ADLS Orchestrator - Main loop for autonomous issue processing
 *
 * Coordinates issues through lifecycle stages:
 * ready → plan → implement → verify → review → integrate → done
 */

import { IssueQueue, type Issue, type IssueState, retryLogger } from "@adls/core/types";
import type { ToolContext, ToolResult } from "@adls/core/types";
import { RollbackManager } from "@adls/core/rollback-manager";
import {
  PlannerPlugin,
  CodeGeneratorPlugin,
  CodexCodeGeneratorPlugin,
  TypeScriptCompilerPlugin,
  TestRunnerPlugin,
  CodexReviewPlugin
} from "@adls/plugins";

/**
 * Stage handler function type
 */
type StageHandler = (issue: Issue) => Promise<StageResult>;

/**
 * Result from executing a stage
 */
interface StageResult {
  success: boolean;
  nextState: IssueState;
  metadata?: Record<string, any>;
  error?: string;
}

/**
 * Autonomy level (Phase 4: Progressive Autonomy)
 */
type AutonomyLevel = "manual" | "semi-auto" | "full-auto";

/**
 * Autonomy stats tracking (Phase 4)
 */
interface AutonomyStats {
  successfulMerges: number;
  failedMerges: number;
  totalAttempts: number;
  currentLevel: AutonomyLevel;
  changesBudget: number;
  changesMade: number;
}

/**
 * Auto-merge policy configuration
 */
interface AutoMergePolicy {
  /** Whether auto-merge is enabled */
  enabled: boolean;
  /** Minimum test coverage percentage (0-100) */
  minTestCoverage: number;
  /** Maximum risk score (0-100) */
  maxRiskScore: number;
  /** Require all validators to pass */
  requireAllValidators: boolean;
  /** Labels that allow auto-merge */
  allowedLabels: string[];
  /** Labels that block auto-merge */
  blockedLabels: string[];
  /** Number of required approvals (0 for full autonomy) */
  requiredApprovals: number;
}

/**
 * Progressive autonomy configuration (Phase 4)
 */
interface ProgressiveAutonomyConfig {
  /** Enable adaptive risk tolerance */
  enabled: boolean;
  /** Initial autonomy level */
  initialLevel: AutonomyLevel;
  /** Maximum autonomous changes before human approval */
  maxChangesBudget: number;
  /** Success rate threshold to upgrade level (0-1) */
  upgradeThreshold: number;
  /** Failure rate threshold to downgrade level (0-1) */
  downgradeThreshold: number;
}

/**
 * Escalation configuration (Phase 5)
 */
interface EscalationConfig {
  /** Enable human escalation */
  enabled: boolean;
  /** Post GitHub comment after N failed attempts */
  afterAttempts: number;
  /** Include diagnostic information */
  includeDiagnostics: boolean;
}

/**
 * Orchestrator configuration
 */
interface OrchestratorConfig {
  /** Path to queue persistence file */
  queuePath?: string;
  /** Max concurrent issues to process */
  maxConcurrent?: number;
  /** Whether to run continuously or process once */
  continuous?: boolean;
  /** Interval between queue checks (ms) */
  pollInterval?: number;
  /** Auto-merge policy */
  autoMergePolicy?: Partial<AutoMergePolicy>;
  /** Progressive autonomy configuration (Phase 4) */
  progressiveAutonomy?: Partial<ProgressiveAutonomyConfig>;
  /** Escalation configuration (Phase 5) */
  escalation?: Partial<EscalationConfig>;

  /** Optional plugin overrides (for testing with mocks) */
  plugins?: {
    planner?: PlannerPlugin;
    codeGenerator?: CodeGeneratorPlugin | CodexCodeGeneratorPlugin;
    typescriptCompiler?: TypeScriptCompilerPlugin;
    testRunner?: TestRunnerPlugin;
    codexReviewer?: CodexReviewPlugin;
  };
}

/**
 * Orchestrator manages the autonomous development loop
 */
export class Orchestrator {
  private queue: IssueQueue;
  private config: Required<Omit<OrchestratorConfig, 'autoMergePolicy' | 'progressiveAutonomy' | 'escalation' | 'plugins'>> & {
    autoMergePolicy: AutoMergePolicy;
    progressiveAutonomy: ProgressiveAutonomyConfig;
    escalation: EscalationConfig;
    plugins?: OrchestratorConfig['plugins'];
  };
  private running: boolean = false;
  private stageHandlers: Map<IssueState, StageHandler>;
  private plannerPlugin: PlannerPlugin;
  private codeGeneratorPlugin: CodeGeneratorPlugin | CodexCodeGeneratorPlugin;
  private typescriptCompilerPlugin: TypeScriptCompilerPlugin;
  private testRunnerPlugin: TestRunnerPlugin;
  private codexReviewPlugin: CodexReviewPlugin;
  private rollbackManager: RollbackManager;
  private autonomyStats: AutonomyStats;

  constructor(config: OrchestratorConfig = {}) {
    // Default auto-merge policy (conservative settings)
    const defaultAutoMergePolicy: AutoMergePolicy = {
      enabled: false,  // Disabled by default for safety
      minTestCoverage: 80,
      maxRiskScore: 30,
      requireAllValidators: true,
      allowedLabels: ["enhancement", "bug", "documentation"],
      blockedLabels: ["breaking-change", "security", "needs-review"],
      requiredApprovals: 0  // Full autonomy when enabled
    };

    // Default progressive autonomy configuration (Phase 4)
    const defaultProgressiveAutonomy: ProgressiveAutonomyConfig = {
      enabled: false,  // Disabled by default
      initialLevel: "manual",
      maxChangesBudget: 100,
      upgradeThreshold: 0.90,  // 90% success rate to upgrade
      downgradeThreshold: 0.70  // <70% success rate to downgrade
    };

    // Default escalation configuration (Phase 5)
    const defaultEscalation: EscalationConfig = {
      enabled: true,  // Enabled by default
      afterAttempts: 3,
      includeDiagnostics: true
    };

    this.config = {
      queuePath: config.queuePath || ".agent-loop/queue-state.json",
      maxConcurrent: config.maxConcurrent || 3,
      continuous: config.continuous ?? false,
      pollInterval: config.pollInterval || 5000,
      autoMergePolicy: {
        ...defaultAutoMergePolicy,
        ...(config.autoMergePolicy || {})
      },
      progressiveAutonomy: {
        ...defaultProgressiveAutonomy,
        ...(config.progressiveAutonomy || {})
      },
      escalation: {
        ...defaultEscalation,
        ...(config.escalation || {})
      },
      plugins: config.plugins
    };

    // Initialize autonomy stats (Phase 4)
    const statsPath = `${this.config.queuePath.replace('.json', '')}-autonomy-stats.json`;
    this.autonomyStats = this.loadAutonomyStats(statsPath);

    this.queue = new IssueQueue({
      persistencePath: this.config.queuePath
    });

    // Initialize plugins (use injected plugins or default implementations)
    this.plannerPlugin = config.plugins?.planner || new PlannerPlugin({
      saveArtifacts: true,
      artifactsDir: ".agent-loop/artifacts"
    });

    // Use Codex for code generation (better code quality)
    this.codeGeneratorPlugin = config.plugins?.codeGenerator || new CodexCodeGeneratorPlugin({
      saveArtifacts: true,
      artifactsDir: ".agent-loop/artifacts",
      repoRoot: process.cwd()
    });

    this.typescriptCompilerPlugin = config.plugins?.typescriptCompiler || new TypeScriptCompilerPlugin();
    this.testRunnerPlugin = config.plugins?.testRunner || new TestRunnerPlugin();

    // Use Codex for code review (quality, completeness, best practices)
    this.codexReviewPlugin = config.plugins?.codexReviewer || new CodexReviewPlugin({
      saveArtifacts: true,
      artifactsDir: ".agent-loop/artifacts",
      repoRoot: process.cwd()
    });

    // Initialize rollback manager
    this.rollbackManager = new RollbackManager({
      checkpointsDir: ".agent-loop/checkpoints",
      repoRoot: process.cwd(),
      autoRollback: true,
      testFailureThreshold: 0.1,    // 10% test failure triggers rollback
      coverageDropThreshold: 0.05   // 5% coverage drop triggers rollback
    });

    // Register stage handlers
    this.stageHandlers = new Map();
    this.registerHandlers();
  }

  /**
   * Register handlers for each stage
   */
  private registerHandlers(): void {
    this.stageHandlers.set("ready", this.handleReady.bind(this));
    this.stageHandlers.set("plan", this.handlePlan.bind(this));
    this.stageHandlers.set("implement", this.handleImplement.bind(this));
    this.stageHandlers.set("verify", this.handleVerify.bind(this));
    this.stageHandlers.set("review", this.handleReview.bind(this));
    this.stageHandlers.set("integrate", this.handleIntegrate.bind(this));
  }

  /**
   * Start the orchestrator
   */
  async start(): Promise<void> {
    this.running = true;
    console.log("🚀 Orchestrator started");
    console.log(`   Queue path: ${this.config.queuePath}`);
    console.log(`   Continuous: ${this.config.continuous}`);
    console.log("");

    if (this.config.continuous) {
      await this.runContinuous();
    } else {
      await this.runOnce();
    }
  }

  /**
   * Stop the orchestrator
   */
  stop(): void {
    this.running = false;
    console.log("\n🛑 Orchestrator stopped");
  }

  /**
   * Process the queue once
   */
  private async runOnce(): Promise<void> {
    const stats = this.queue.getStats();
    console.log("📊 Queue Statistics:");
    console.log(`   Total issues: ${stats.total}`);
    console.log(`   By state: ${JSON.stringify(stats.byState)}`);
    console.log("");

    if (stats.total === 0) {
      console.log("   No issues in queue");
      return;
    }

    // Process next issue
    const issue = this.queue.getNext();
    if (issue) {
      await this.processIssue(issue);
    } else {
      console.log("   No issues ready for processing");
    }
  }

  /**
   * Run continuously, processing issues as they become available
   */
  private async runContinuous(): Promise<void> {
    while (this.running) {
      const issue = this.queue.getNext();

      if (issue) {
        await this.processIssue(issue);
      } else {
        // No issues ready, wait before checking again
        await new Promise(resolve => setTimeout(resolve, this.config.pollInterval));
      }
    }
  }

  /**
   * Process a single issue through its current stage
   */
  async processIssue(issue: Issue): Promise<void> {
    console.log(`\n🔄 Processing issue #${issue.id}: ${issue.title}`);
    console.log(`   Current state: ${issue.state}`);
    console.log(`   Priority: ${issue.priority}`);
    console.log(`   Attempts: ${issue.metadata.attempts}/${issue.metadata.maxAttempts}`);

    // Get handler for current stage
    const handler = this.stageHandlers.get(issue.state);

    if (!handler) {
      console.log(`   ⚠️  No handler for state: ${issue.state}`);
      return;
    }

    try {
      // Execute stage handler
      const result = await handler(issue);

      if (result.success) {
        const currentIssue = this.queue.getIssue(issue.id);

        if (!currentIssue) {
          console.log(`   ⚠️  Issue #${issue.id} missing from queue; skipping stage result`);
          return;
        }

        if (currentIssue.state !== issue.state) {
          console.log(
            `   ⏭️  Stage result ignored for issue #${issue.id}: state changed to ${currentIssue.state.toUpperCase()}`
          );
          return;
        }

        console.log(`   ✅ Stage ${issue.state} completed successfully`);

        // Log retry success if this was a retry attempt
        if (currentIssue.metadata.attempts > 0) {
          retryLogger.logRetrySuccess({
            issueId: issue.id,
            stage: issue.state,
            attemptNumber: currentIssue.metadata.attempts,
            duration: result.metadata?.duration
          });
        }

        // Reset attempts on successful stage completion
        this.queue.resetAttempts(issue.id);

        // Update metadata if provided
        if (result.metadata) {
          this.queue.updateMetadata(issue.id, result.metadata);
        }

        const preTransitionIssue = this.queue.getIssue(issue.id);
        if (!preTransitionIssue) {
          console.log(`   ⚠️  Issue #${issue.id} missing before transition; skipping state update`);
          return;
        }

        if (preTransitionIssue.state !== issue.state) {
          console.log(
            `   ⏭️  Transition skipped for issue #${issue.id}: state changed to ${preTransitionIssue.state.toUpperCase()}`
          );
          return;
        }

        // Transition to next state
        this.queue.updateState(issue.id, result.nextState);
        console.log(`   → Transitioned to: ${result.nextState}`);
      } else {
        const currentIssue = this.queue.getIssue(issue.id);

        if (!currentIssue) {
          console.log(`   ⚠️  Issue #${issue.id} missing from queue; skipping stage result`);
          return;
        }

        if (currentIssue.state !== issue.state) {
          console.log(
            `   ⏭️  Stage failure ignored for issue #${issue.id}: state changed to ${currentIssue.state.toUpperCase()}`
          );
          return;
        }

        console.log(`   ❌ Stage ${issue.state} failed: ${result.error}`);

        // Update error in metadata AND merge result metadata (for validation findings, etc.)
        this.queue.updateMetadata(issue.id, {
          lastError: result.error,
          ...(result.metadata || {})
        });

        // Increment attempts FIRST (so logs show correct attempt number)
        this.queue.incrementAttempts(issue.id);

        // Get updated issue with incremented attempt
        const updatedIssue = this.queue.getIssue(issue.id);

        // Log stage failure with findings (now shows correct attempt number)
        retryLogger.logStageFailure({
          issueId: issue.id,
          stage: issue.state,
          attempt: updatedIssue?.metadata.attempts || 1,
          maxAttempts: issue.metadata.maxAttempts,
          error: result.error || "Unknown error",
          verifyFindings: updatedIssue?.metadata.verifyFindings,
          reviewFindings: updatedIssue?.metadata.reviewFindings,
          duration: result.metadata?.duration
        });

        // Check if max attempts exceeded
        if (updatedIssue && updatedIssue.state === "failed") {
          console.log(`   ⚠️  Max attempts exceeded, marked as failed`);

          // Log max attempts exceeded
          retryLogger.logMaxAttempts({
            issueId: issue.id,
            stage: issue.state,
            attempts: updatedIssue.metadata.attempts,
            maxAttempts: updatedIssue.metadata.maxAttempts
          });

          // Phase 5: Escalate to human if enabled
          if (this.config.escalation.enabled && updatedIssue.metadata.attempts >= this.config.escalation.afterAttempts) {
            await this.escalateToHuman(updatedIssue, {
              reason: `Max attempts (${updatedIssue.metadata.maxAttempts}) exceeded in ${issue.state.toUpperCase()} stage`,
              prNumber: updatedIssue.metadata.prNumber,
              prUrl: updatedIssue.metadata.prUrl
            });
          }
        } else {
          // Determine retry state: verify/review failures go back to implement
          let retryState: IssueState = result.nextState;
          if (issue.state === "verify" || issue.state === "review") {
            retryState = "implement";
            console.log(`   🔄 Will retry from IMPLEMENT (attempt ${updatedIssue?.metadata.attempts}/${updatedIssue?.metadata.maxAttempts})`);
          } else {
            console.log(`   🔄 Will retry ${issue.state.toUpperCase()} (attempt ${updatedIssue?.metadata.attempts}/${updatedIssue?.metadata.maxAttempts})`);
          }

          // Log retry transition
          retryLogger.logRetryTransition({
            issueId: issue.id,
            fromState: issue.state,
            toState: retryState,
            attempt: updatedIssue?.metadata.attempts || 0,
            maxAttempts: updatedIssue?.metadata.maxAttempts || 3,
            verifyFindings: updatedIssue?.metadata.verifyFindings,
            reviewFindings: updatedIssue?.metadata.reviewFindings
          });

          const transitionCheckIssue = this.queue.getIssue(issue.id);
          if (!transitionCheckIssue) {
            console.log(`   ⚠️  Issue #${issue.id} missing before retry transition; skipping state update`);
            return;
          }

          if (transitionCheckIssue.state !== issue.state) {
            console.log(
              `   ⏭️  Retry transition skipped for issue #${issue.id}: state changed to ${transitionCheckIssue.state.toUpperCase()}`
            );
            return;
          }

          // Transition to retry state
          this.queue.updateState(issue.id, retryState);
          console.log(`   → Transitioned to: ${retryState}`);
        }
      }
    } catch (error) {
      console.error(`   💥 Unexpected error in stage ${issue.state}:`, error);

      // Increment attempts and record error
      this.queue.incrementAttempts(issue.id);
      this.queue.updateMetadata(issue.id, {
        lastError: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Handler: ready → plan
   * Fetch issue details and prepare for planning
   */
  private async handleReady(issue: Issue): Promise<StageResult> {
    console.log(`   📋 READY stage: Preparing issue for planning`);

    // TODO: Fetch full issue details from GitHub
    // For now, just transition to plan

    return {
      success: true,
      nextState: "plan"
    };
  }

  /**
   * Handler: plan → implement
   * Generate implementation plan using PlannerPlugin
   */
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

  /**
   * Handler: implement → verify
   * Generate code using Codex with feedback from previous failures
   */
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
      // Create checkpoint before implementing (for rollback safety)
      if (issue.metadata.attempts === 0) {
        await this.rollbackManager.createCheckpoint(issue.id, 'implement', {
          testsPassed: 0,
          testsFailed: 0,
          coverage: issue.metadata.coverage || 0
        });
      }

      // Merge findings from both verify and review stages for retry feedback
      const allPreviousErrors = [
        ...(issue.metadata.verifyFindings || []),
        ...(issue.metadata.reviewFindings || [])
      ];

      // Build context for code generator plugin
      const ctx: ToolContext = {
        issueId: issue.id,
        stage: "implement",
        env: {},
        config: {
          issueTitle: issue.title,
          issueBody: issue.body,
          planJson: issue.metadata.planJson,
          // Pass ALL validation errors (verify + review) for self-correction
          previousErrors: allPreviousErrors,
          attemptNumber: issue.metadata.attempts
        }
      };

      // Show feedback loop info
      if (issue.metadata.attempts > 0 && allPreviousErrors.length > 0) {
        const verifyErrors = (issue.metadata.verifyFindings || []).filter((f: any) => f.severity === "error").length;
        const reviewErrors = (issue.metadata.reviewFindings || []).filter((f: any) => f.severity === "error").length;
        console.log(`   🔄 Retry attempt ${issue.metadata.attempts + 1} with feedback:`);
        if (verifyErrors > 0) {
          console.log(`      ${verifyErrors} error(s) from VERIFY stage`);
        }
        if (reviewErrors > 0) {
          console.log(`      ${reviewErrors} error(s) from REVIEW stage`);
        }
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

      // Install dependencies if package.json was generated
      const projectPath = this.extractProjectPath(generatedData.files);
      if (projectPath && generatedData.files.some((f: string) => f.endsWith('package.json'))) {
        const { existsSync } = await import("node:fs");
        const { join } = await import("node:path");
        const { execSync } = await import("node:child_process");

        const packageJsonPath = join(process.cwd(), projectPath, "package.json");
        const nodeModulesPath = join(process.cwd(), projectPath, "node_modules");

        if (existsSync(packageJsonPath) && !existsSync(nodeModulesPath)) {
          console.log(`   📦 Installing dependencies...`);
          try {
            execSync("bun install", {
              cwd: join(process.cwd(), projectPath),
              stdio: "inherit"
            });
            console.log(`   ✅ Dependencies installed`);
          } catch (error) {
            console.warn(`   ⚠️  Dependency installation failed: ${error instanceof Error ? error.message : String(error)}`);
            // Don't fail the stage - continue to verification
          }
        }

        // Apply Bun-friendly TypeScript configuration fixes
        await this.fixTypeScriptConfig(projectPath);
      }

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

  /**
   * Handler: verify → review
   * Run TypeScript compilation and tests
   */
  private async handleVerify(issue: Issue): Promise<StageResult> {
    console.log(`   🔬 VERIFY stage: Running TypeScript compilation and tests`);

    try {
      // Determine project path from generated files
      const projectPath = this.extractProjectPath(issue.metadata.files || []);
      if (!projectPath) {
        return {
          success: false,
          nextState: "verify",
          error: "No project path found in issue metadata"
        };
      }

      console.log(`   📂 Project path: ${projectPath}`);

      // Build context for validators
      const ctx: ToolContext = {
        issueId: issue.id,
        stage: "verify",
        env: {},
        config: {
          projectPath
        }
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
        const errorCount = tscResult.validation?.findings?.filter(f => f.severity === "error").length || 0;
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
        const errorCount = testResult.validation?.findings?.filter(f => f.severity === "error").length || 0;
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

        // Collect all findings
        const allFindings = validationResults.flatMap(r => r.findings);
        const errorFindings = allFindings.filter(f => f.severity === "error");

        // Check if we should rollback based on test metrics
        const testsPassed = testResult.validation?.passed ?
          (testResult.validation.findings?.filter((f: any) => f.severity !== "error").length || 0) : 0;
        const testsFailed = testResult.validation?.findings?.filter((f: any) => f.severity === "error").length || 0;

        const rollbackDecision = await this.rollbackManager.shouldRollback(issue.id, {
          testsPassed,
          testsFailed,
          coverage: issue.metadata.coverage || 0
        });

        if (rollbackDecision.shouldRollback) {
          console.log(`   ⏪ Auto-rollback triggered: ${rollbackDecision.reason}`);
          await this.rollbackManager.rollback(issue.id);
        }

        return {
          success: false,
          nextState: "verify",
          error: `Verification failed: ${errorFindings.length} error(s) found`,
          metadata: {
            validationResults,
            verifyPassed: false,
            verifyFindings: allFindings
          }
        };
      }
    } catch (error) {
      console.error(`   ❌ Verification error: ${error instanceof Error ? error.message : String(error)}`);

      return {
        success: false,
        nextState: "verify",
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Extract project path from list of generated files
   * E.g., ["examples/crossword-generator/src/generator.ts"] -> "examples/crossword-generator"
   */
  private extractProjectPath(files: string[]): string | null {
    if (!files || files.length === 0) return null;

    // Take first file and extract directory up to package.json level
    const firstFile = files[0];
    const parts = firstFile.split("/");

    // For examples/<project>/ structure, take first two parts
    if (parts[0] === "examples" && parts.length >= 2) {
      return `${parts[0]}/${parts[1]}`;
    }

    // For other structures, try to find directory with package.json
    // For now, just return the parent directory of the first file
    return parts.slice(0, -1).join("/");
  }

  /**
   * Fix TypeScript configuration after code generation
   * Applies Bun-friendly settings to generated tsconfig.json
   */
  private async fixTypeScriptConfig(projectPath: string): Promise<void> {
    const { readFileSync, writeFileSync, existsSync } = await import("node:fs");
    const { join } = await import("node:path");

    const tsconfigPath = join(process.cwd(), projectPath, "tsconfig.json");

    if (!existsSync(tsconfigPath)) {
      return;
    }

    try {
      console.log(`   🔧 Applying Bun-friendly TypeScript configuration...`);

      const tsconfigContent = readFileSync(tsconfigPath, "utf-8");
      const tsconfig = JSON.parse(tsconfigContent);

      let modified = false;

      // Fix 1: Change module to ESNext (Bun-compatible)
      if (tsconfig.compilerOptions?.module === "NodeNext") {
        tsconfig.compilerOptions.module = "ESNext";
        modified = true;
      }

      // Fix 2: Change moduleResolution to Bundler (Bun-compatible)
      if (tsconfig.compilerOptions?.moduleResolution === "NodeNext") {
        tsconfig.compilerOptions.moduleResolution = "Bundler";
        modified = true;
      }

      // Fix 3: Ensure bun-types is in types array (needed for bun:test imports)
      if (!tsconfig.compilerOptions) {
        tsconfig.compilerOptions = {};
      }
      if (!Array.isArray(tsconfig.compilerOptions.types)) {
        tsconfig.compilerOptions.types = ["bun-types"];
        modified = true;
      } else if (!tsconfig.compilerOptions.types.includes("bun-types")) {
        tsconfig.compilerOptions.types.push("bun-types");
        modified = true;
      }

      if (modified) {
        writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2), "utf-8");
        console.log(`   ✅ TypeScript configuration fixed`);
      } else {
        console.log(`   ℹ️  TypeScript configuration already compatible`);
      }
    } catch (error) {
      console.warn(`   ⚠️  Failed to fix TypeScript configuration: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Handler: review → integrate
   * Visual validation and code review
   */
  private async handleReview(issue: Issue): Promise<StageResult> {
    console.log(`   👀 REVIEW stage: Visual validation and code review`);

    try {
      // Determine project path from generated files
      const projectPath = this.extractProjectPath(issue.metadata.files || []);
      if (!projectPath) {
        return {
          success: false,
          nextState: "review",
          error: "No project path found in issue metadata"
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
        const errorCount = reviewResult.validation?.findings?.filter(f => f.severity === "error").length || 0;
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
        // Review failed - collect findings and go back to implement
        console.log(`   ❌ REVIEW stage failed - code quality issues found`);

        // Collect all findings
        const allFindings = validationResults.flatMap(r => r.findings);
        const errorFindings = allFindings.filter(f => f.severity === "error");

        // Check if we should rollback (review failures count as test failures)
        const reviewErrors = errorFindings.length;
        const rollbackDecision = await this.rollbackManager.shouldRollback(issue.id, {
          testsPassed: 0,
          testsFailed: reviewErrors,
          coverage: issue.metadata.coverage || 0
        });

        if (rollbackDecision.shouldRollback) {
          console.log(`   ⏪ Auto-rollback triggered: ${rollbackDecision.reason}`);
          await this.rollbackManager.rollback(issue.id);
        }

        return {
          success: false,
          nextState: "review",
          error: `Review failed: ${errorFindings.length} quality issue(s) found`,
          metadata: {
            validationResults,
            reviewPassed: false,
            reviewFindings: allFindings
          }
        };
      }
    } catch (error) {
      console.error(`   ❌ Review error: ${error instanceof Error ? error.message : String(error)}`);

      return {
        success: false,
        nextState: "review",
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Handler: integrate → done
   * Create PR and merge
   */
  private async handleIntegrate(issue: Issue): Promise<StageResult> {
    console.log(`   🔀 INTEGRATE stage: Creating PR`);

    try {
      // Phase 2: Pre-PR Validation
      console.log(`   🔍 Validating code quality...`);

      const validation = await this.validatePrePR(issue);
      if (!validation.valid) {
        return {
          success: false,
          nextState: "integrate",
          error: `Pre-PR validation failed: ${validation.reason}`
        };
      }

      console.log(`   ✅ Pre-PR validation passed`);

      // Phase 2: Branch Safety Check
      await this.ensureSafeBranch();

      // Extract metadata for PR body
      const planJson = issue.metadata.planJson;
      const files = issue.metadata.files || [];
      const generator = issue.metadata.generator || "unknown";

      // Build PR title and body
      const prTitle = `${issue.title} (#${issue.id})`;
      const prBody = this.buildPRBody(issue, planJson, files, generator);

      console.log(`   📝 PR Title: ${prTitle}`);
      console.log(`   📊 Summary:`);
      console.log(`      - Files: ${files.length}`);
      console.log(`      - Generator: ${generator}`);
      console.log(`      - Plan complexity: ${planJson?.complexity || "N/A"}/10`);

      // Create PR using gh CLI
      console.log(`   📄 Creating pull request...`);
      const { prNumber, prUrl } = await this.createPullRequest(issue.id, prTitle, prBody);

      // Phase 2: Conflict Detection (after branch created)
      const branchName = `adls/issue-${issue.id}`;
      const conflictCheck = await this.checkForConflicts(branchName);

      if (conflictCheck.hasConflicts) {
        console.warn(`   ⚠️  ${conflictCheck.details}`);
        console.warn(`   ⚠️  PR created but may need manual conflict resolution`);
      } else {
        console.log(`   ✅ No merge conflicts detected`);
      }

      // Phase 3: Auto-Merge Logic
      const riskScore = this.calculateRiskScore(issue);
      console.log(`   📊 Risk score: ${riskScore}/100`);

      const mergeDecision = this.shouldAutoMerge(issue, riskScore);

      let autoMerged = false;
      let autoMergeError: string | undefined;

      if (mergeDecision.allowed) {
        console.log(`   ✅ Auto-merge approved: ${mergeDecision.reason}`);

        // Phase 4: Check changes budget before auto-merge
        if (this.checkChangesBudget()) {
          console.warn(`   ⚠️  Changes budget exhausted (${this.autonomyStats.changesMade}/${this.autonomyStats.changesBudget})`);
          console.warn(`   ℹ️  Auto-merge blocked - human approval required`);
          console.log(`   ℹ️  PR created successfully, manual merge required`);

          autoMergeError = "Changes budget exhausted";
        } else {
          // Enable auto-merge
          const mergeResult = await this.autoMergePR(prNumber);

          if (mergeResult.success) {
            autoMerged = true;
            console.log(`   🎉 Auto-merge enabled! PR will merge automatically when checks pass.`);

            // Phase 4: Track successful auto-merge attempt
            await this.trackMergeResult(true);
            this.autonomyStats.changesMade++;
            console.log(`   📊 Changes made: ${this.autonomyStats.changesMade}/${this.autonomyStats.changesBudget}`);
          } else {
            autoMergeError = mergeResult.error;
            console.warn(`   ⚠️  Auto-merge failed: ${mergeResult.error}`);
            console.warn(`   ℹ️  PR created successfully, manual merge required`);

            // Phase 4: Track failed auto-merge attempt
            await this.trackMergeResult(false);
          }
        }
      } else {
        console.log(`   ℹ️  Auto-merge not allowed: ${mergeDecision.reason}`);
        console.log(`   ℹ️  PR created successfully, manual merge required`);
      }

      return {
        success: true,
        nextState: "done",
        metadata: {
          prTitle,
          prBody,
          prNumber,
          prUrl,
          readyForPR: true,
          riskScore,
          autoMerged,
          autoMergeReason: mergeDecision.reason,
          autoMergeError
        }
      };
    } catch (error) {
      console.error(`   ❌ Integration error: ${error instanceof Error ? error.message : String(error)}`);

      return {
        success: false,
        nextState: "integrate",
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Validate issue is ready for PR creation
   */
  private async validatePrePR(issue: Issue): Promise<{ valid: boolean; reason?: string }> {
    // Check all validation results passed
    const validationResults = issue.metadata.validationResults || [];

    if (validationResults.length === 0) {
      return {
        valid: false,
        reason: "No validation results found - code hasn't been validated"
      };
    }

    const allPassed = validationResults.every((r: any) => r.passed);
    if (!allPassed) {
      const failedValidators = validationResults
        .filter((r: any) => !r.passed)
        .map((r: any) => r.validator)
        .join(", ");

      return {
        valid: false,
        reason: `Not all validators passed: ${failedValidators}`
      };
    }

    // Check no critical findings remain
    const allFindings = [
      ...(issue.metadata.verifyFindings || []),
      ...(issue.metadata.reviewFindings || [])
    ];
    const criticalFindings = allFindings.filter((f: any) => f.severity === "error");

    if (criticalFindings.length > 0) {
      return {
        valid: false,
        reason: `${criticalFindings.length} critical finding(s) remain`
      };
    }

    // Check required metadata is present
    if (!issue.metadata.files || issue.metadata.files.length === 0) {
      return {
        valid: false,
        reason: "No files generated"
      };
    }

    if (!issue.metadata.planJson) {
      return {
        valid: false,
        reason: "No implementation plan found"
      };
    }

    return { valid: true };
  }

  /**
   * Ensure we're not on a protected branch
   */
  private async ensureSafeBranch(): Promise<void> {
    const { execSync } = await import("node:child_process");

    try {
      const currentBranch = execSync("git branch --show-current", {
        encoding: "utf-8",
        stdio: "pipe"
      }).trim();

      const protectedBranches = ["main", "master", "production", "prod"];

      if (protectedBranches.includes(currentBranch)) {
        throw new Error(
          `Cannot create PR from protected branch: ${currentBranch}. ` +
          `Please ensure code is generated on a working branch.`
        );
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("protected branch")) {
        throw error;
      }
      // Other errors (like git not found) are less critical
      console.warn(`   ⚠️  Could not verify branch safety: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Check for potential merge conflicts with main
   */
  private async checkForConflicts(branchName: string): Promise<{ hasConflicts: boolean; details?: string }> {
    const { execSync } = await import("node:child_process");

    try {
      // Fetch latest main to ensure we have up-to-date remote
      console.log(`   🔄 Fetching latest main...`);
      execSync("git fetch origin main", { stdio: "pipe" });

      // Get the merge base between our branch and origin/main
      const mergeBase = execSync(
        `git merge-base ${branchName} origin/main`,
        { encoding: "utf-8", stdio: "pipe" }
      ).trim();

      // Check if merge would have conflicts using merge-tree
      const mergeTreeOutput = execSync(
        `git merge-tree ${mergeBase} ${branchName} origin/main`,
        { encoding: "utf-8", stdio: "pipe" }
      );

      // If merge-tree output contains conflict markers, there are conflicts
      const hasConflicts = mergeTreeOutput.includes("<<<<<<<") ||
                          mergeTreeOutput.includes(">>>>>>>") ||
                          mergeTreeOutput.includes("=======");

      if (hasConflicts) {
        // Extract file names with conflicts
        const conflictFiles = mergeTreeOutput
          .split("\n")
          .filter(line => line.includes("+<<<<<<<"))
          .map(line => line.split(":")[0])
          .filter(Boolean);

        return {
          hasConflicts: true,
          details: `Conflicts detected in ${conflictFiles.length} file(s): ${conflictFiles.slice(0, 3).join(", ")}${conflictFiles.length > 3 ? "..." : ""}`
        };
      }

      return { hasConflicts: false };
    } catch (error) {
      // If conflict detection fails, log warning but don't block PR
      console.warn(`   ⚠️  Could not check for conflicts: ${error instanceof Error ? error.message : String(error)}`);
      return { hasConflicts: false };
    }
  }

  /**
   * Create a pull request on GitHub
   */
  private async createPullRequest(
    issueId: number,
    title: string,
    body: string
  ): Promise<{ prNumber: number; prUrl: string }> {
    const { execSync } = await import("node:child_process");

    try {
      // Create feature branch
      const branchName = `adls/issue-${issueId}`;
      console.log(`   🌿 Creating branch: ${branchName}`);

      // Get current branch to return to it later if needed
      const currentBranch = execSync("git branch --show-current", {
        encoding: "utf-8",
        stdio: "pipe"
      }).trim();

      // Check if branch exists
      try {
        execSync(`git rev-parse --verify ${branchName}`, { stdio: "pipe" });
        // Branch exists, need to delete it
        console.log(`   🗑️  Deleting existing branch: ${branchName}`);

        // If we're on the branch we want to delete, checkout a different branch first
        if (currentBranch === branchName) {
          execSync(`git checkout -`, { stdio: "pipe" });
        }

        execSync(`git branch -D ${branchName}`, { stdio: "pipe" });
      } catch {
        // Branch doesn't exist, continue
      }

      // Create and checkout branch
      execSync(`git checkout -b ${branchName}`, { stdio: "pipe" });

      // Stage all generated files
      execSync("git add .", { stdio: "pipe" });

      // Escape special characters in title and body for shell
      const escapedTitle = title.replace(/"/g, '\\"');
      const escapedBody = body.replace(/"/g, '\\"').replace(/\$/g, '\\$');

      // Commit with issue title and bot identity
      execSync(
        `git -c user.name="ADLS Bot" -c user.email="adls@localhost" commit -m "${escapedTitle}\n\n${escapedBody}"`,
        { stdio: "pipe" }
      );

      console.log(`   📤 Pushing branch to origin...`);

      // Push to remote
      execSync(`git push -u origin ${branchName}`, { stdio: "pipe" });

      console.log(`   📝 Creating pull request with gh CLI...`);

      // Create PR using gh CLI with heredoc for body to avoid escaping issues
      const prOutput = execSync(
        `gh pr create --title "${escapedTitle}" --body "${escapedBody}" --head ${branchName}`,
        { encoding: "utf-8" }
      );

      // Extract PR URL from output (last line)
      const prUrl = prOutput.trim().split("\n").pop() || "";

      // Get PR number from URL
      const prNumber = parseInt(prUrl.split("/").pop() || "0");

      console.log(`   ✅ PR created: ${prUrl}`);

      return { prNumber, prUrl };
    } catch (error) {
      // Enhanced error handling with specific messages
      const errorMessage = error instanceof Error ? error.message : String(error);

      // Check for common error scenarios
      if (errorMessage.includes("gh: command not found") || errorMessage.includes("gh:") && errorMessage.includes("not found")) {
        throw new Error(
          `GitHub CLI (gh) not found. Please install it: https://cli.github.com/`
        );
      }

      if (errorMessage.includes("authentication") || errorMessage.includes("auth")) {
        throw new Error(
          `GitHub CLI not authenticated. Run: gh auth login`
        );
      }

      if (errorMessage.includes("remote") || errorMessage.includes("origin")) {
        throw new Error(
          `Git remote 'origin' not configured or unreachable: ${errorMessage}`
        );
      }

      if (errorMessage.includes("Permission denied") || errorMessage.includes("403")) {
        throw new Error(
          `Permission denied. Check repository access and gh CLI token scopes.`
        );
      }

      // Generic error with original message
      throw new Error(
        `Failed to create PR: ${errorMessage}`
      );
    }
  }

  /**
   * Build PR body from issue and metadata
   */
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

  /**
   * Calculate risk score for auto-merge decision (0-100, lower is safer)
   */
  private calculateRiskScore(issue: Issue): number {
    let score = 0;

    // Factor 1: Complexity (0-40 points)
    // Higher complexity = higher risk
    const complexity = issue.metadata.planJson?.complexity || 5;
    score += (complexity / 10) * 40;

    // Factor 2: File count (0-20 points)
    // More files = higher risk
    const fileCount = (issue.metadata.files || []).length;
    if (fileCount > 20) {
      score += 20;
    } else if (fileCount > 10) {
      score += 15;
    } else if (fileCount > 5) {
      score += 10;
    } else {
      score += 5;
    }

    // Factor 3: Retry attempts (0-20 points)
    // More retries = higher risk (code was problematic)
    const attempts = issue.metadata.attempts || 0;
    score += Math.min(attempts * 5, 20);

    // Factor 4: Validation findings (0-20 points)
    // Even if passed, warnings indicate risk
    const allFindings = [
      ...(issue.metadata.verifyFindings || []),
      ...(issue.metadata.reviewFindings || [])
    ];
    const warningCount = allFindings.filter((f: any) => f.severity === "warning").length;
    score += Math.min(warningCount * 2, 20);

    // Ensure score is in range 0-100
    return Math.min(Math.max(Math.round(score), 0), 100);
  }

  /**
   * Check if PR should be auto-merged based on policy and risk
   */
  private shouldAutoMerge(issue: Issue, riskScore: number): { allowed: boolean; reason: string } {
    const policy = this.config.autoMergePolicy;

    // Check 1: Auto-merge enabled
    if (!policy.enabled) {
      return {
        allowed: false,
        reason: "Auto-merge is disabled in policy"
      };
    }

    // Check 2: Risk score threshold
    if (riskScore > policy.maxRiskScore) {
      return {
        allowed: false,
        reason: `Risk score (${riskScore}) exceeds threshold (${policy.maxRiskScore})`
      };
    }

    // Check 3: All validators passed (if required)
    if (policy.requireAllValidators) {
      const validationResults = issue.metadata.validationResults || [];
      const allPassed = validationResults.every((r: any) => r.passed);

      if (!allPassed) {
        return {
          allowed: false,
          reason: "Not all validators passed"
        };
      }
    }

    // Check 4: Test coverage (if available)
    if (issue.metadata.coverage !== undefined) {
      if (issue.metadata.coverage < policy.minTestCoverage) {
        return {
          allowed: false,
          reason: `Test coverage (${issue.metadata.coverage}%) below threshold (${policy.minTestCoverage}%)`
        };
      }
    }

    // Check 5: Label restrictions
    const issueLabels = issue.labels || [];

    // Check blocked labels
    const hasBlockedLabel = issueLabels.some(label =>
      policy.blockedLabels.includes(label)
    );
    if (hasBlockedLabel) {
      const blockedLabel = issueLabels.find(label => policy.blockedLabels.includes(label));
      return {
        allowed: false,
        reason: `Issue has blocked label: ${blockedLabel}`
      };
    }

    // Check allowed labels (if list is not empty, at least one must match)
    if (policy.allowedLabels.length > 0) {
      const hasAllowedLabel = issueLabels.some(label =>
        policy.allowedLabels.includes(label)
      );
      if (!hasAllowedLabel) {
        return {
          allowed: false,
          reason: `Issue does not have any allowed labels: ${policy.allowedLabels.join(", ")}`
        };
      }
    }

    // All checks passed
    return {
      allowed: true,
      reason: `Risk score: ${riskScore}/100, all validation checks passed`
    };
  }

  /**
   * Enable auto-merge on a PR using gh CLI
   */
  private async autoMergePR(prNumber: number): Promise<{ success: boolean; error?: string }> {
    const { execSync } = await import("node:child_process");

    try {
      console.log(`   🔀 Enabling auto-merge for PR #${prNumber}...`);

      // Enable auto-merge with squash merge
      execSync(
        `gh pr merge ${prNumber} --auto --squash`,
        { encoding: "utf-8", stdio: "pipe" }
      );

      console.log(`   ✅ Auto-merge enabled for PR #${prNumber}`);

      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      console.error(`   ❌ Failed to enable auto-merge: ${errorMessage}`);

      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Load autonomy stats from persistence file (Phase 4)
   */
  private loadAutonomyStats(path: string): AutonomyStats {
    try {
      const { existsSync, readFileSync } = require("node:fs");
      if (existsSync(path)) {
        const data = JSON.parse(readFileSync(path, "utf-8"));
        return data as AutonomyStats;
      }
    } catch (error) {
      console.warn(`Failed to load autonomy stats: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Return default stats
    return {
      successfulMerges: 0,
      failedMerges: 0,
      totalAttempts: 0,
      currentLevel: this.config?.progressiveAutonomy?.initialLevel || "manual",
      changesBudget: this.config?.progressiveAutonomy?.maxChangesBudget || 100,
      changesMade: 0
    };
  }

  /**
   * Save autonomy stats to persistence file (Phase 4)
   */
  private async saveAutonomyStats(): Promise<void> {
    try {
      const { writeFileSync, mkdirSync } = require("node:fs");
      const { dirname } = require("node:path");

      const statsPath = `${this.config.queuePath.replace('.json', '')}-autonomy-stats.json`;
      const dir = dirname(statsPath);

      // Ensure directory exists
      mkdirSync(dir, { recursive: true });

      // Write stats to file
      writeFileSync(statsPath, JSON.stringify(this.autonomyStats, null, 2), "utf-8");
    } catch (error) {
      console.error(`Failed to save autonomy stats: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Track merge result and update autonomy stats (Phase 4)
   */
  private async trackMergeResult(success: boolean): Promise<void> {
    if (success) {
      this.autonomyStats.successfulMerges++;
    } else {
      this.autonomyStats.failedMerges++;
    }
    this.autonomyStats.totalAttempts++;

    // Update autonomy level based on success rate
    await this.updateAutonomyLevel();

    // Persist stats
    await this.saveAutonomyStats();
  }

  /**
   * Update autonomy level based on success rate (Phase 4)
   */
  private async updateAutonomyLevel(): Promise<void> {
    if (!this.config.progressiveAutonomy.enabled) {
      return;
    }

    // Calculate success rate
    const successRate = this.autonomyStats.totalAttempts > 0
      ? this.autonomyStats.successfulMerges / this.autonomyStats.totalAttempts
      : 0;

    const currentLevel = this.autonomyStats.currentLevel;
    let newLevel = currentLevel;

    // Upgrade if success rate exceeds threshold
    if (successRate >= this.config.progressiveAutonomy.upgradeThreshold) {
      if (currentLevel === "manual") {
        newLevel = "semi-auto";
      } else if (currentLevel === "semi-auto") {
        newLevel = "full-auto";
      }
    }

    // Downgrade if success rate falls below threshold
    else if (successRate < this.config.progressiveAutonomy.downgradeThreshold) {
      if (currentLevel === "full-auto") {
        newLevel = "semi-auto";
      } else if (currentLevel === "semi-auto") {
        newLevel = "manual";
      }
    }

    // Update level if changed
    if (newLevel !== currentLevel) {
      console.log(`   📊 Autonomy level updated: ${currentLevel} → ${newLevel}`);
      console.log(`   📈 Success rate: ${(successRate * 100).toFixed(1)}%`);

      this.autonomyStats.currentLevel = newLevel;

      // Adjust auto-merge policy risk threshold based on level
      if (newLevel === "manual") {
        this.config.autoMergePolicy.maxRiskScore = 20;  // Very conservative
        this.config.autoMergePolicy.enabled = false;
      } else if (newLevel === "semi-auto") {
        this.config.autoMergePolicy.maxRiskScore = 30;  // Default
        this.config.autoMergePolicy.enabled = true;
      } else if (newLevel === "full-auto") {
        this.config.autoMergePolicy.maxRiskScore = 40;  // Relaxed
        this.config.autoMergePolicy.enabled = true;
      }
    }
  }

  /**
   * Check if changes budget has been exhausted (Phase 4)
   */
  private checkChangesBudget(): boolean {
    if (!this.config.progressiveAutonomy.enabled) {
      return false;
    }

    return this.autonomyStats.changesMade >= this.autonomyStats.changesBudget;
  }

  /**
   * Escalate issue to human via GitHub comment (Phase 5)
   */
  private async escalateToHuman(
    issue: Issue,
    context: { reason: string; prNumber?: number; prUrl?: string }
  ): Promise<void> {
    if (!this.config.escalation.enabled) {
      console.log(`   ℹ️  Escalation disabled, skipping GitHub comment`);
      return;
    }

    const { execSync } = await import("node:child_process");

    try {
      console.log(`   🚨 Escalating to human: ${context.reason}`);

      // Build diagnostic info
      const diagnostics = this.config.escalation.includeDiagnostics
        ? this.buildDiagnostics(issue)
        : "";

      // Build comment body
      const comment = `
🤖 **ADLS Escalation**

I've attempted to process this issue autonomously but encountered an issue:

**Reason:** ${context.reason}

${context.prUrl ? `**PR:** ${context.prUrl}` : ""}

${diagnostics}

**Next Steps:**
${context.prUrl ? "- Review the findings in the PR description" : ""}
${context.prUrl ? "- Manually merge if code looks good" : ""}
- Close the PR and update the issue if changes needed
- Adjust issue requirements if needed

**Metadata:**
- Attempts: ${issue.metadata.attempts}/${issue.metadata.maxAttempts}
- Risk Score: ${this.calculateRiskScore(issue)}/100
- Complexity: ${issue.metadata.planJson?.complexity || "N/A"}/10
- Generator: ${issue.metadata.generator || "unknown"}
      `.trim();

      // Escape special characters for shell
      const escapedComment = comment.replace(/"/g, '\\"').replace(/\$/g, '\\$');

      // Post comment via gh CLI
      execSync(
        `gh issue comment ${issue.id} --body "${escapedComment}"`,
        { stdio: "inherit" }
      );

      console.log(`   ✅ Escalation comment posted to issue #${issue.id}`);

      // Mark issue as blocked
      this.queue.updateState(issue.id, "blocked");
    } catch (error) {
      console.error(`   ❌ Failed to post escalation comment: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Build diagnostic information for escalation
   */
  private buildDiagnostics(issue: Issue): string {
    let diagnostics = `\n**Diagnostic Information:**\n`;

    // Validation results
    if (issue.metadata.validationResults) {
      diagnostics += `\n_Validation Results:_\n`;
      const results = issue.metadata.validationResults as any[];
      results.forEach(result => {
        const icon = result.passed ? "✅" : "❌";
        diagnostics += `- ${icon} ${result.validator}\n`;
      });
    }

    // Verify findings
    const verifyFindings = issue.metadata.verifyFindings || [];
    if (verifyFindings.length > 0) {
      diagnostics += `\n_Verification Findings:_\n`;
      const errors = verifyFindings.filter((f: any) => f.severity === "error").length;
      const warnings = verifyFindings.filter((f: any) => f.severity === "warning").length;
      diagnostics += `- Errors: ${errors}\n`;
      diagnostics += `- Warnings: ${warnings}\n`;
    }

    // Review findings
    const reviewFindings = issue.metadata.reviewFindings || [];
    if (reviewFindings.length > 0) {
      diagnostics += `\n_Review Findings:_\n`;
      const errors = reviewFindings.filter((f: any) => f.severity === "error").length;
      const warnings = reviewFindings.filter((f: any) => f.severity === "warning").length;
      diagnostics += `- Errors: ${errors}\n`;
      diagnostics += `- Warnings: ${warnings}\n`;
    }

    // Last error
    if (issue.metadata.lastError) {
      diagnostics += `\n_Last Error:_\n`;
      diagnostics += `\`\`\`\n${issue.metadata.lastError}\n\`\`\`\n`;
    }

    return diagnostics;
  }

  /**
   * Get the queue for external access
   */
  getQueue(): IssueQueue {
    return this.queue;
  }

  /**
   * Manually retry an issue from the specified stage.
   * Used when a human edits metadata (plan/code/PR) via dashboard.
   */
  async retryIssue(
    issueId: number,
    options: {
      resetToStage?: IssueState;
      reason?: string;
      clearFindings?: boolean;
    } = {}
  ): Promise<{ success: boolean; message: string; state?: IssueState }> {
    const issue = this.queue.getIssue(issueId);
    if (!issue) {
      return { success: false, message: `Issue #${issueId} not found` };
    }

    const previousState = issue.state;
    const targetStage: IssueState = options.resetToStage ?? "ready";
    const allowedStages: IssueState[] = ["ready", "plan", "implement", "verify", "review", "integrate"];

    if (!allowedStages.includes(targetStage)) {
      return {
        success: false,
        message: `Cannot reset issue to unsupported stage: ${targetStage}`
      };
    }

    // Reset attempt counter
    this.queue.resetAttempts(issueId);

    // Optionally clear previous findings/errors to avoid stale feedback
    if (options.clearFindings !== false) {
      this.queue.updateMetadata(issueId, {
        lastError: undefined,
        verifyFindings: [],
        reviewFindings: [],
        autoMergeError: undefined
      });
    }

    // Force state transition (manual override)
    this.queue.updateState(issueId, targetStage, undefined, { force: true });

    console.log(
      `   🔁 Manual retry scheduled for issue #${issueId}: ${previousState} → ${targetStage}` +
      (options.reason ? ` (${options.reason})` : "")
    );

    return {
      success: true,
      message: `Issue reset to ${targetStage}`,
      state: targetStage
    };
  }

  /**
   * Trigger re-validation (VERIFY stage) after manual file edits.
   */
  async revalidateIssue(
    issueId: number,
    options: { reason?: string } = {}
  ): Promise<{ success: boolean; message: string; state?: IssueState }> {
    return this.retryIssue(issueId, {
      resetToStage: "verify",
      reason: options.reason ?? "Manual file edit triggered re-validation"
    });
  }

  /**
   * Update the existing pull request on GitHub after manual metadata edits.
   */
  async updatePullRequest(issueId: number): Promise<{ success: boolean; message: string }> {
    const issue = this.queue.getIssue(issueId);
    if (!issue) {
      return { success: false, message: `Issue #${issueId} not found` };
    }

    const prNumber = issue.metadata.prNumber;
    const prTitle = issue.metadata.prTitle || `${issue.title} (#${issue.id})`;
    const prBody = issue.metadata.prBody || `Updated manually via dashboard\n\nCloses #${issue.id}`;

    if (!prNumber) {
      return { success: false, message: "No pull request associated with this issue" };
    }

    try {
      const { execSync } = await import("node:child_process");

      const escapedTitle = prTitle.replace(/"/g, '\\"');
      const escapedBody = prBody.replace(/"/g, '\\"').replace(/\$/g, '\\$');

      execSync(
        `gh pr edit ${prNumber} --title "${escapedTitle}" --body "${escapedBody}"`,
        { stdio: "pipe" }
      );

      console.log(`   📝 PR #${prNumber} updated via dashboard metadata edit`);

      return {
        success: true,
        message: `Pull request #${prNumber} updated`
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`   ❌ Failed to update PR #${prNumber}: ${message}`);

      return {
        success: false,
        message: `Failed to update PR: ${message}`
      };
    }
  }

  /**
   * Get orchestrator statistics
   */
  getStats(): {
    queue: ReturnType<IssueQueue["getStats"]>;
    running: boolean;
  } {
    return {
      queue: this.queue.getStats(),
      running: this.running
    };
  }
}

/**
 * CLI entry point
 */
const meta = import.meta as { main?: boolean };
if (meta.main) {
  const args = process.argv.slice(2);

  const config: OrchestratorConfig = {
    continuous: args.includes("--continuous") || args.includes("-c")
  };

  const orchestrator = new Orchestrator(config);

  // Handle graceful shutdown
  process.on("SIGINT", () => {
    orchestrator.stop();
    process.exit(0);
  });

  await orchestrator.start();
}
