/**
 * RollbackManager Tests
 *
 * Tests for the three bug fixes:
 * 1. Directory cleanup (rmSync instead of unlinkSync)
 * 2. Git identity for checkpoint commits
 * 3. Coverage-based rollback disabled
 */

import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { RollbackManager } from "./rollback-manager";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { join } from "node:path";

describe("RollbackManager Bug Fixes", () => {
  const testRepoRoot = join(process.cwd(), ".test-rollback");
  const testCheckpointsDir = join(testRepoRoot, ".checkpoints");
  let rollbackManager: RollbackManager;
  let initialCommit: string;

  beforeEach(() => {
    // Create test directory
    if (existsSync(testRepoRoot)) {
      rmSync(testRepoRoot, { recursive: true, force: true });
    }
    mkdirSync(testRepoRoot, { recursive: true });

    // Initialize git repo
    execSync("git init", { cwd: testRepoRoot, stdio: "pipe" });

    // Create initial commit (required for git to work)
    writeFileSync(join(testRepoRoot, "README.md"), "# Test Repo");
    execSync("git add .", { cwd: testRepoRoot, stdio: "pipe" });
    execSync(
      'git -c user.name="Test" -c user.email="test@localhost" commit -m "Initial commit"',
      { cwd: testRepoRoot, stdio: "pipe" }
    );

    // Get initial commit SHA
    initialCommit = execSync("git rev-parse HEAD", {
      cwd: testRepoRoot,
      encoding: "utf-8"
    }).trim();

    // Create RollbackManager
    rollbackManager = new RollbackManager({
      checkpointsDir: testCheckpointsDir,
      repoRoot: testRepoRoot,
      autoRollback: true
    });
  });

  afterEach(() => {
    // Clean up test directory
    if (existsSync(testRepoRoot)) {
      rmSync(testRepoRoot, { recursive: true, force: true });
    }
  });

  test("Bug #1: Directory cleanup works with rmSync", async () => {
    // Create a checkpoint
    await rollbackManager.createCheckpoint(1, "implement", {
      testsPassed: 5,
      testsFailed: 0,
      coverage: 80
    });

    // Verify checkpoint directory exists
    const checkpointDir = join(testCheckpointsDir, "issue-1");
    expect(existsSync(checkpointDir)).toBe(true);

    // Verify checkpoint file exists
    const files = execSync(`ls ${checkpointDir}`, { encoding: "utf-8" }).trim().split("\n");
    expect(files.length).toBeGreaterThan(0);

    // Clean up checkpoints
    await rollbackManager.cleanup(1);

    // Verify directory is ACTUALLY deleted (this was the bug)
    expect(existsSync(checkpointDir)).toBe(false);
  });

  test("Bug #2: Git commits work without user config", async () => {
    // Unset git config to simulate fresh environment
    try {
      execSync("git config --unset user.name", { cwd: testRepoRoot, stdio: "pipe" });
    } catch {}
    try {
      execSync("git config --unset user.email", { cwd: testRepoRoot, stdio: "pipe" });
    } catch {}

    // This should NOT throw (previously would fail without user.name/email)
    const checkpoint = await rollbackManager.createCheckpoint(2, "implement", {
      testsPassed: 3,
      testsFailed: 0,
      coverage: 75
    });

    // Verify commit was created
    expect(checkpoint.commitSha).toBeTruthy();
    expect(checkpoint.commitSha.length).toBe(40); // Full SHA

    // Verify commit message
    const commitMsg = execSync(`git log -1 --format=%s ${checkpoint.commitSha}`, {
      cwd: testRepoRoot,
      encoding: "utf-8"
    }).trim();
    expect(commitMsg).toContain("[ADLS Checkpoint]");
    expect(commitMsg).toContain("Issue #2");

    // Verify commit author (should be ADLS Bot, not fail)
    const author = execSync(`git log -1 --format="%an <%ae>" ${checkpoint.commitSha}`, {
      cwd: testRepoRoot,
      encoding: "utf-8"
    }).trim();
    expect(author).toBe("ADLS Bot <adls@localhost>");
  });

  test("Bug #3: Coverage-based rollback is disabled", async () => {
    // Create baseline checkpoint with 80% coverage
    await rollbackManager.createCheckpoint(3, "implement", {
      testsPassed: 8,
      testsFailed: 0,
      coverage: 80
    });

    // Simulate coverage drop to 50% (30% drop > 5% threshold)
    const decision = await rollbackManager.shouldRollback(3, {
      testsPassed: 5,
      testsFailed: 0,
      coverage: 50  // 30% drop from 80%
    });

    // Coverage-based rollback should NOT trigger (it's commented out)
    expect(decision.shouldRollback).toBe(false);
    expect(decision.reason).toBe("Metrics within acceptable thresholds");
  });

  test("Test failure rollback still works", async () => {
    // Create baseline checkpoint
    await rollbackManager.createCheckpoint(4, "implement", {
      testsPassed: 10,
      testsFailed: 0,
      coverage: 0
    });

    // Simulate 50% test failure rate (> 10% threshold)
    const decision = await rollbackManager.shouldRollback(4, {
      testsPassed: 5,
      testsFailed: 5,
      coverage: 0
    });

    // Test-based rollback SHOULD still trigger
    expect(decision.shouldRollback).toBe(true);
    expect(decision.reason).toContain("Test failure rate");
    expect(decision.reason).toContain("50.0%");
  });

  test("Rollback to checkpoint works", async () => {
    // Create checkpoint at initial state
    const checkpoint = await rollbackManager.createCheckpoint(5, "implement", {
      testsPassed: 0,
      testsFailed: 0,
      coverage: 0
    });

    // Make some changes
    writeFileSync(join(testRepoRoot, "new-file.txt"), "test content");
    execSync("git add .", { cwd: testRepoRoot, stdio: "pipe" });
    execSync(
      'git -c user.name="Test" -c user.email="test@localhost" commit -m "Test change"',
      { cwd: testRepoRoot, stdio: "pipe" }
    );

    // Verify file exists
    expect(existsSync(join(testRepoRoot, "new-file.txt"))).toBe(true);

    // Rollback to checkpoint
    await rollbackManager.rollback(5);

    // Verify file is gone (rolled back)
    expect(existsSync(join(testRepoRoot, "new-file.txt"))).toBe(false);

    // Verify we're at checkpoint commit
    const currentCommit = execSync("git rev-parse HEAD", {
      cwd: testRepoRoot,
      encoding: "utf-8"
    }).trim();
    expect(currentCommit).toBe(checkpoint.commitSha);
  });
});
