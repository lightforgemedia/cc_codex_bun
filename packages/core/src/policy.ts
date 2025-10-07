export interface AutonomyPolicy {
  maxAutonomousChanges: number;
  requireHumanApproval: string[];
  autoMergeConditions: {
    minTestCoverage: number;
    maxRiskScore: number;
    requiredValidators: string[];
  };
  escalation: {
    attemptLimit: number;          // failed attempts before human gate
    conflictDisagreement: number;  // e.g., 0.5 => 50% model disagreement
  };
}

export const defaultPolicy: AutonomyPolicy = {
  maxAutonomousChanges: 100,
  requireHumanApproval: [".github/workflows/*", "package.json", "*.config.*", ".env*"],
  autoMergeConditions: {
    minTestCoverage: 0.8,
    maxRiskScore: 0.3,
    requiredValidators: ["codex", "security", "vision-dual"]
  },
  escalation: {
    attemptLimit: 3,
    conflictDisagreement: 0.5
  }
};
