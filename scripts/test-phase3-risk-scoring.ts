#!/usr/bin/env bun

/**
 * Test Phase 3: Risk Scoring and Auto-Merge Decision Logic (Unit Tests)
 *
 * Tests the risk calculation and auto-merge decision logic directly,
 * without requiring actual PR creation or git operations.
 */

import { Orchestrator } from "../apps/agent-loop/src/orchestrator";
import type { Issue } from "@adls/core/types";

console.log("🧪 Testing Phase 3: Risk Scoring & Auto-Merge Decision Logic\n");

// Access private methods via reflection for testing
function testRiskScoring(orchestrator: any, issue: Issue): number {
  return orchestrator.calculateRiskScore(issue);
}

function testAutoMergeDecision(orchestrator: any, issue: Issue, riskScore: number): { allowed: boolean; reason: string } {
  return orchestrator.shouldAutoMerge(issue, riskScore);
}

const scenarios = [
  {
    name: "✅ Scenario 1: Low Risk - Auto-Merge Allowed",
    autoMergePolicy: {
      enabled: true,
      minTestCoverage: 80,
      maxRiskScore: 30,
      requireAllValidators: true,
      allowedLabels: ["enhancement"],
      blockedLabels: ["breaking-change"],
      requiredApprovals: 0
    },
    issue: {
      id: 401,
      title: "Low risk enhancement",
      body: "Simple change",
      state: "integrate" as const,
      priority: 5,
      labels: ["enhancement"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: { summary: "Simple", complexity: 3 },
        files: ["file1.ts", "file2.ts"],
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 }
        ],
        verifyFindings: [],
        reviewFindings: [],
        coverage: 85
      }
    },
    expectedRiskScore: { min: 10, max: 20 },
    expectedAutoMerge: true
  },
  {
    name: "❌ Scenario 2: High Risk - Exceeds Threshold",
    autoMergePolicy: {
      enabled: true,
      minTestCoverage: 80,
      maxRiskScore: 30,
      requireAllValidators: true,
      allowedLabels: [],
      blockedLabels: [],
      requiredApprovals: 0
    },
    issue: {
      id: 402,
      title: "High risk feature",
      body: "Complex change",
      state: "integrate" as const,
      priority: 5,
      labels: ["enhancement"],
      metadata: {
        attempts: 2,
        maxAttempts: 3,
        planJson: { summary: "Complex", complexity: 9 },
        files: Array.from({ length: 15 }, (_, i) => `file${i}.ts`),
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [
            { severity: "warning", message: "W1" },
            { severity: "warning", message: "W2" },
            { severity: "warning", message: "W3" }
          ], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 }
        ],
        verifyFindings: [
          { severity: "warning", message: "W1" },
          { severity: "warning", message: "W2" },
          { severity: "warning", message: "W3" }
        ],
        reviewFindings: [],
        coverage: 85
      }
    },
    expectedRiskScore: { min: 50, max: 70 },
    expectedAutoMerge: false
  },
  {
    name: "❌ Scenario 3: Low Coverage",
    autoMergePolicy: {
      enabled: true,
      minTestCoverage: 80,
      maxRiskScore: 30,
      requireAllValidators: true,
      allowedLabels: [],
      blockedLabels: [],
      requiredApprovals: 0
    },
    issue: {
      id: 403,
      title: "Low coverage",
      body: "Feature",
      state: "integrate" as const,
      priority: 5,
      labels: ["enhancement"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: { summary: "Feature", complexity: 3 },
        files: ["file1.ts"],
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 }
        ],
        verifyFindings: [],
        reviewFindings: [],
        coverage: 60
      }
    },
    expectedRiskScore: { min: 10, max: 20 },
    expectedAutoMerge: false
  },
  {
    name: "❌ Scenario 4: Blocked Label",
    autoMergePolicy: {
      enabled: true,
      minTestCoverage: 80,
      maxRiskScore: 30,
      requireAllValidators: true,
      allowedLabels: [],
      blockedLabels: ["breaking-change"],
      requiredApprovals: 0
    },
    issue: {
      id: 404,
      title: "Breaking change",
      body: "Feature",
      state: "integrate" as const,
      priority: 5,
      labels: ["enhancement", "breaking-change"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: { summary: "Feature", complexity: 5 },
        files: ["file1.ts"],
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 }
        ],
        verifyFindings: [],
        reviewFindings: [],
        coverage: 90
      }
    },
    expectedRiskScore: { min: 20, max: 30 },
    expectedAutoMerge: false
  },
  {
    name: "❌ Scenario 5: Policy Disabled",
    autoMergePolicy: {
      enabled: false,
      minTestCoverage: 80,
      maxRiskScore: 30,
      requireAllValidators: true,
      allowedLabels: [],
      blockedLabels: [],
      requiredApprovals: 0
    },
    issue: {
      id: 405,
      title: "Simple feature",
      body: "Feature",
      state: "integrate" as const,
      priority: 5,
      labels: ["enhancement"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: { summary: "Feature", complexity: 3 },
        files: ["file1.ts"],
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 }
        ],
        verifyFindings: [],
        reviewFindings: [],
        coverage: 90
      }
    },
    expectedRiskScore: { min: 10, max: 20 },
    expectedAutoMerge: false
  },
  {
    name: "❌ Scenario 6: Missing Allowed Label",
    autoMergePolicy: {
      enabled: true,
      minTestCoverage: 80,
      maxRiskScore: 30,
      requireAllValidators: true,
      allowedLabels: ["enhancement", "bug"],
      blockedLabels: [],
      requiredApprovals: 0
    },
    issue: {
      id: 406,
      title: "Feature",
      body: "Feature",
      state: "integrate" as const,
      priority: 5,
      labels: ["documentation"],  // Not in allowed list
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: { summary: "Feature", complexity: 3 },
        files: ["file1.ts"],
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 }
        ],
        verifyFindings: [],
        reviewFindings: [],
        coverage: 90
      }
    },
    expectedRiskScore: { min: 10, max: 20 },
    expectedAutoMerge: false
  }
];

console.log(`Running ${scenarios.length} test scenarios...\n`);
console.log("=".repeat(80));

let passCount = 0;
let failCount = 0;

for (const scenario of scenarios) {
  console.log(`\n${scenario.name}`);
  console.log("-".repeat(80));

  try {
    // Create orchestrator with specific policy
    const orchestrator = new Orchestrator({
      queuePath: `.agent-loop/queue-phase3-unit-${scenario.issue.id}.json`,
      continuous: false,
      autoMergePolicy: scenario.autoMergePolicy
    });

    // Test risk scoring
    const riskScore = testRiskScoring(orchestrator, scenario.issue);
    console.log(`   Risk Score: ${riskScore}/100 (expected: ${scenario.expectedRiskScore.min}-${scenario.expectedRiskScore.max})`);

    // Validate risk score
    const riskScoreValid = riskScore >= scenario.expectedRiskScore.min && riskScore <= scenario.expectedRiskScore.max;

    if (!riskScoreValid) {
      console.log(`   ⚠️  Risk score outside expected range`);
    }

    // Test auto-merge decision
    const decision = testAutoMergeDecision(orchestrator, scenario.issue, riskScore);
    console.log(`   Auto-Merge: ${decision.allowed ? "✅ Allowed" : "❌ Blocked"}`);
    console.log(`   Reason: ${decision.reason}`);

    // Validate decision
    const decisionCorrect = decision.allowed === scenario.expectedAutoMerge;

    if (riskScoreValid && decisionCorrect) {
      console.log(`✅ TEST PASSED`);
      passCount++;
    } else {
      if (!riskScoreValid) {
        console.log(`❌ TEST FAILED - Risk score out of range`);
      }
      if (!decisionCorrect) {
        console.log(`❌ TEST FAILED - Expected auto-merge=${scenario.expectedAutoMerge}, got ${decision.allowed}`);
      }
      failCount++;
    }
  } catch (error) {
    console.error(`❌ TEST FAILED - Error: ${error instanceof Error ? error.message : String(error)}`);
    failCount++;
  }
}

console.log("\n" + "=".repeat(80));
console.log("Test Results");
console.log("=".repeat(80));
console.log(`\n✅ Passed: ${passCount}/${scenarios.length}`);
console.log(`❌ Failed: ${failCount}/${scenarios.length}`);

if (failCount === 0) {
  console.log(`\n🎉 All tests passed! Phase 3 risk scoring and auto-merge logic working correctly.`);
  console.log(`\n📝 Summary:`);
  console.log(`   - Risk scoring algorithm: Complexity (40%) + Files (20%) + Retries (20%) + Warnings (20%)`);
  console.log(`   - Decision logic: Policy enabled, risk threshold, coverage, validators, labels`);
  console.log(`   - All edge cases validated`);
} else {
  console.log(`\n⚠️  ${failCount} test(s) failed. Review failures above.`);
  process.exit(1);
}

console.log("");
