#!/usr/bin/env bun

/**
 * Test Phase 2: Validation & Safety Gates
 *
 * Tests all pre-PR validation checks:
 * 1. ✅ Passing scenario (all validators pass)
 * 2. ❌ Failing scenario (validators fail)
 * 3. ❌ Missing metadata scenario
 * 4. ❌ Critical findings scenario
 */

import { Orchestrator } from "../apps/agent-loop/src/orchestrator";

console.log("🧪 Testing Phase 2: Validation & Safety Gates\n");

// Create orchestrator
const orchestrator = new Orchestrator({
  queuePath: ".agent-loop/queue-state-phase2-test.json",
  continuous: false
});

// Test scenarios
const scenarios = [
  {
    name: "✅ Scenario 1: All Validators Pass",
    issue: {
      id: 101,
      title: "Test Issue - All Validators Pass",
      body: "This should pass all validation gates",
      state: "integrate" as const,
      priority: 5,
      labels: ["test"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: {
          summary: "Test implementation",
          complexity: 3,
          acceptanceCriteria: ["Criterion 1", "Criterion 2"]
        },
        files: ["test/file1.ts", "test/file2.ts"],
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 },
          { validator: "codex-review", passed: true, findings: [], duration: 200 }
        ],
        verifyFindings: [],
        reviewFindings: [],
        verifyPassed: true,
        reviewPassed: true
      }
    },
    expectedResult: "✅ PASS - PR should be created"
  },
  {
    name: "❌ Scenario 2: Validator Failed",
    issue: {
      id: 102,
      title: "Test Issue - Validator Failed",
      body: "This should fail - TypeScript validation failed",
      state: "integrate" as const,
      priority: 5,
      labels: ["test"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: {
          summary: "Test implementation",
          complexity: 3,
          acceptanceCriteria: ["Criterion 1"]
        },
        files: ["test/file1.ts"],
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: false, findings: [{ severity: "error", message: "Type error" }], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 }
        ],
        verifyFindings: [{ severity: "error", message: "Type error found" }],
        reviewFindings: []
      }
    },
    expectedResult: "❌ FAIL - Should block PR: Not all validators passed"
  },
  {
    name: "❌ Scenario 3: No Files Generated",
    issue: {
      id: 103,
      title: "Test Issue - No Files",
      body: "This should fail - no files generated",
      state: "integrate" as const,
      priority: 5,
      labels: ["test"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: {
          summary: "Test implementation",
          complexity: 3
        },
        files: [], // Empty!
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [], duration: 100 }
        ]
      }
    },
    expectedResult: "❌ FAIL - Should block PR: No files generated"
  },
  {
    name: "❌ Scenario 4: Critical Findings Remain",
    issue: {
      id: 104,
      title: "Test Issue - Critical Findings",
      body: "This should fail - critical errors remain",
      state: "integrate" as const,
      priority: 5,
      labels: ["test"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: {
          summary: "Test implementation",
          complexity: 3
        },
        files: ["test/file1.ts"],
        generator: "codex",
        validationResults: [
          { validator: "typescript-compiler", passed: true, findings: [], duration: 100 },
          { validator: "test-runner", passed: true, findings: [], duration: 50 }
        ],
        verifyFindings: [
          { severity: "error", message: "Critical bug found" },
          { severity: "error", message: "Security vulnerability" }
        ],
        reviewFindings: []
      }
    },
    expectedResult: "❌ FAIL - Should block PR: 2 critical findings remain"
  },
  {
    name: "❌ Scenario 5: No Validation Results",
    issue: {
      id: 105,
      title: "Test Issue - No Validation",
      body: "This should fail - code never validated",
      state: "integrate" as const,
      priority: 5,
      labels: ["test"],
      metadata: {
        attempts: 0,
        maxAttempts: 3,
        planJson: {
          summary: "Test implementation",
          complexity: 3
        },
        files: ["test/file1.ts"],
        generator: "codex",
        validationResults: [] // Empty!
      }
    },
    expectedResult: "❌ FAIL - Should block PR: No validation results found"
  }
];

console.log(`Running ${scenarios.length} test scenarios...\n`);
console.log("=".repeat(80));

let passCount = 0;
let failCount = 0;

for (const scenario of scenarios) {
  console.log(`\n${scenario.name}`);
  console.log(`Expected: ${scenario.expectedResult}`);
  console.log("-".repeat(80));

  try {
    // Add issue to queue
    orchestrator.getQueue().addIssue(scenario.issue);

    // Process INTEGRATE stage
    await orchestrator.processIssue(scenario.issue);

    // Get updated issue
    const updatedIssue = orchestrator.getQueue().getIssue(scenario.issue.id);

    if (updatedIssue) {
      const hasPR = !!updatedIssue.metadata.prUrl;
      const error = updatedIssue.metadata.lastError;

      if (scenario.name.startsWith("✅")) {
        // Should pass
        if (hasPR) {
          console.log(`✅ TEST PASSED - PR created: ${updatedIssue.metadata.prUrl}`);
          passCount++;
        } else {
          console.log(`❌ TEST FAILED - Expected PR but got error: ${error}`);
          failCount++;
        }
      } else {
        // Should fail
        if (!hasPR && error) {
          console.log(`✅ TEST PASSED - Correctly blocked: ${error}`);
          passCount++;
        } else if (hasPR) {
          console.log(`❌ TEST FAILED - PR should have been blocked but was created`);
          failCount++;
        } else {
          console.log(`❌ TEST FAILED - Unknown state: hasPR=${hasPR}, error=${error}`);
          failCount++;
        }
      }
    } else {
      console.log(`❌ TEST FAILED - Could not retrieve updated issue`);
      failCount++;
    }
  } catch (error) {
    console.error(`❌ TEST FAILED - Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
    failCount++;
  }
}

console.log("\n" + "=".repeat(80));
console.log("Test Results");
console.log("=".repeat(80));
console.log(`\n✅ Passed: ${passCount}/${scenarios.length}`);
console.log(`❌ Failed: ${failCount}/${scenarios.length}`);

if (failCount === 0) {
  console.log(`\n🎉 All tests passed! Phase 2 validation gates working correctly.`);
} else {
  console.log(`\n⚠️  ${failCount} test(s) failed. Review failures above.`);
  process.exit(1);
}

console.log("");
