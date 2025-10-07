export type Severity = "error" | "warning" | "info";

export interface Finding {
  severity: Severity;
  message: string;
  file?: string;
  selector?: string;
  box?: { x: number; y: number; width: number; height: number };
}

export interface Validation {
  validator: string;
  passed: boolean;
  findings: Finding[];
  suggestions: string[];
}

export type IssueState =
  | "ready" | "plan" | "implement" | "verify" | "review" | "integrate" | "done" | "failed" | "blocked";

export interface ToolContext {
  issueId: number;
  stage: IssueState;
  env: Record<string, string>;
  files?: string[];
  previousResults?: ToolResult[];
  config?: Record<string, unknown>;
}

export interface ToolResult {
  success: boolean;
  output?: any;
  validation?: Validation;
  artifacts?: {
    files?: string[];
    logs?: string[];
    coverage?: number;
    screenshots?: string[];
  };
  metrics?: { duration: number; cost?: number; tokensUsed?: number };
}

export interface ToolPlugin {
  name: string;
  type: "validator" | "implementer" | "analyzer" | "tester";
  estimateDuration(): number;
  isApplicable(ctx: ToolContext): boolean;
  execute(ctx: ToolContext): Promise<ToolResult>;
}
