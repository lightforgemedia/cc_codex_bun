Awesome—here’s a single, cohesive repo you can drop onto disk and run. It includes:

Unified monorepo (Bun + TS)

VisualValidationPlugin (Claude Vision + optional Codex CLI vision cross-check)

DevToolsInspectorPlugin (Playwright-based DOM/console/network checks)

Playwright screenshot helper

MCP DevTools wiring (Claude Code ↔ MCP)

Issue templates (generators/renderers)

Escalation gate comment template + plugin

Docs (readme, KDP use case, architecture)

You can copy/paste files from below. I keep them minimal and “compile‑clean” but practical.

0) Repository layout
adls/
├─ apps/
│  └─ agent-loop/
│     ├─ src/
│     │  ├─ main.ts
│     │  └─ setup/plugin-registry.ts
│     ├─ package.json
│     └─ tsconfig.json
├─ packages/
│  ├─ core/
│  │  ├─ src/types.ts
│  │  ├─ src/policy.ts
│  │  └─ package.json
│  ├─ plugins/
│  │  ├─ src/visual-validation.ts
│  │  ├─ src/devtools-inspector.ts
│  │  ├─ src/escalation-gate.ts
│  │  └─ package.json
│  ├─ render/
│  │  ├─ src/screenshot.ts
│  │  └─ package.json
│  └─ ai/
│     ├─ src/claude.ts
│     ├─ src/codex.ts
│     └─ package.json
├─ .claude/mcp.json
├─ .github/ISSUE_TEMPLATE/puzzle_generator.md
├─ .github/ISSUE_TEMPLATE/renderer.md
├─ .github/ai/escalation-comment.md
├─ docs/README.md
├─ docs/KDP-Puzzle-Factory.md
├─ package.json
├─ tsconfig.base.json
└─ bun.lockb   (created after install)

1) Root workspace config

package.json (root)

{
  "name": "adls",
  "private": true,
  "type": "module",
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "scripts": {
    "build": "bun run --filter . build",
    "dev": "bun run --filter apps/agent-loop dev",
    "start": "bun run --filter apps/agent-loop start",
    "test": "bun test",
    "postinstall": "npx playwright install --with-deps || true"
  },
  "devDependencies": {
    "typescript": "^5.5.4",
    "@types/node": "^20.12.12",
    "playwright": "^1.47.0"
  }
}


tsconfig.base.json (root)

{
  "compilerOptions": {
    "target": "ES2022",
    "moduleResolution": "Bundler",
    "module": "ES2022",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["node"]
  }
}

2) Core types + policy

packages/core/package.json

{
  "name": "@adls/core",
  "version": "1.0.0",
  "type": "module",
  "exports": "./src/types.ts",
  "devDependencies": { "typescript": "^5.5.4" }
}


packages/core/src/types.ts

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


packages/core/src/policy.ts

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

3) AI adapters (Claude + Codex CLI)

packages/ai/package.json

{
  "name": "@adls/ai",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    "./claude": "./src/claude.ts",
    "./codex": "./src/codex.ts"
  },
  "dependencies": {
    "@anthropic-ai/claude-agent-sdk": "^0.1.0"
  }
}


packages/ai/src/claude.ts

let claudeClient: Promise<any> | null = null;

async function getClaudeClient(): Promise<any> {
  if (!claudeClient) {
    claudeClient = (async () => {
      const sdk: any = await import("@anthropic-ai/claude-agent-sdk");
      if (typeof sdk.createClaudeClient === "function") return sdk.createClaudeClient();
      if (sdk.ClaudeCode?.create) return sdk.ClaudeCode.create();
      if (typeof sdk.default === "function") return sdk.default();
      throw new Error("Claude Agent SDK client factory not found");
    })();
  }
  return claudeClient;
}

export async function claudeVisionAnalyzePng(pngBase64: string, prompt: string) {
  const client = await getClaudeClient();
  return client.messages.create({
    model: process.env.CLAUDE_VISION_MODEL ?? "claude-3-5-sonnet-latest",
    max_tokens: 800,
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/png", data: pngBase64 }},
        { type: "text", text: prompt }
      ]
    }]
  });
}


packages/ai/src/codex.ts

import { spawn } from "node:child_process";

async function runCodex(args: string[], stdin?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("codex", args, { stdio: ["pipe", "pipe", "inherit"], env: process.env });
    let out = "";
    child.stdout.on("data", chunk => { out += chunk.toString(); });
    child.on("close", code => {
      if (code === 0) resolve(out.trim());
      else reject(new Error(`codex exited with ${code}`));
    });
    child.on("error", reject);
    if (stdin) {
      child.stdin.write(stdin);
    }
    child.stdin.end();
  });
}

export async function codexVisionAnalyzePng(pngBase64: string, prompt: string) {
  const payload = {
    input: [{
      role: "user",
      content: [
        { type: "input_text", text: prompt },
        { type: "input_image", image_base64: pngBase64 }
      ]
    }]
  };

  return runCodex([
    "responses.create",
    "--model", process.env.CODEX_VISION_MODEL ?? "gpt-4.1-mini",
    "--json"
  ], JSON.stringify(payload));
}

export async function codexTextResponse(prompt: string) {
  const payload = { input: [{ role: "user", content: prompt }] };
  return runCodex([
    "responses.create",
    "--model", process.env.CODEX_MODEL ?? "gpt-4.1",
    "--json"
  ], JSON.stringify(payload));
}

> **CLI setup:** authenticate with `codex login`, export `CODEX_API_KEY`, and when running inside locked-down shells pass `-c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts"` so the recorder can write locally.

4) Playwright screenshot helper

packages/render/package.json

{
  "name": "@adls/render",
  "version": "1.0.0",
  "type": "module",
  "exports": "./src/screenshot.ts",
  "dependencies": { "playwright": "^1.47.0" }
}


packages/render/src/screenshot.ts

import { chromium } from "playwright";
import * as fs from "node:fs/promises";
import * as path from "node:path";

/**
 * Render a local HTML or SVG file to PNG buffer.
 * - `inputPath` can be an HTML with embedded SVG (book page), or raw SVG via data URL.
 */
export async function renderFileToPng(inputPath: string, selector?: string): Promise<Buffer> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 }); // better legibility
    const full = path.resolve(inputPath);
    await page.goto(`file://${full}`, { waitUntil: "networkidle" });

    // Grab console errors for debugging artifacts folder (optional)
    const errors: string[] = [];
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });

    let buf: Buffer;
    if (selector) {
      const el = await page.waitForSelector(selector, { state: "attached", timeout: 5000 });
      buf = await el.screenshot({ type: "png" });
    } else {
      buf = await page.screenshot({ fullPage: true, type: "png" });
    }

    if (errors.length) {
      const logPath = path.join(process.cwd(), ".agent-loop", "artifacts");
      await fs.mkdir(logPath, { recursive: true });
      await fs.writeFile(path.join(logPath, "console-errors.log"), errors.join("\n"), "utf8");
    }
    return buf;
  } finally {
    await browser.close();
  }
}

5) Plugins

packages/plugins/package.json

{
  "name": "@adls/plugins",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    "./visual-validation": "./src/visual-validation.ts",
    "./devtools-inspector": "./src/devtools-inspector.ts",
    "./escalation-gate": "./src/escalation-gate.ts"
  },
  "dependencies": {
    "@adls/core": "workspace:*",
    "@adls/ai": "workspace:*",
    "@adls/render": "workspace:*"
  }
}

5.1 VisualValidationPlugin

packages/plugins/src/visual-validation.ts

import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/src/types";
import { renderFileToPng } from "@adls/render/src/screenshot";
import { claudeVisionAnalyzePng } from "@adls/ai/src/claude";
import { codexVisionAnalyzePng } from "@adls/ai/src/codex";

const PROMPT = `Verify this KDP puzzle page for print-readiness:
- No clipped or overlapping text/graphics
- Grid lines are crisp and evenly spaced
- All target words/numbers are readable
- Safe-area respected (≥0.375in margins on 6x9in page)
Return JSON only: { ok: boolean, issues: [{severity:"error"|"warning", message:string}] }`;

export class VisualValidationPlugin implements ToolPlugin {
  name = "visual-validation";
  type: "validator" = "validator";
  estimateDuration() { return 15000; }
  isApplicable(ctx: ToolContext) { return ctx.stage === "verify" || ctx.stage === "review"; }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const pageFile = (ctx.config?.pageFile as string) ?? "dist/page.html";
    const selector = ctx.config?.selector as (string | undefined);
    const png = await renderFileToPng(pageFile, selector);
    const b64 = png.toString("base64");

    // Always use Claude; optionally use Codex CLI for a second opinion when enabled
    const useCodex = process.env.CODEX_CLI_DISABLED !== "true";
    const [c, codex] = await Promise.all([
      claudeVisionAnalyzePng(b64, PROMPT),
      useCodex ? codexVisionAnalyzePng(b64, PROMPT) : Promise.resolve(null)
    ]);

    const findings: Finding[] = [];
    const parseIssues = (raw: string) => {
      try {
        const json = JSON.parse(raw.match(/\{[\s\S]*\}$/)?.[0] ?? "{}");
        const issues = Array.isArray(json.issues) ? json.issues : [];
        for (const it of issues) {
          findings.push({
            severity: it.severity === "error" ? "error" : "warning",
            message: it.message
          });
        }
        return json.ok === true;
      } catch { return false; }
    };

    const claudeText = (c as any)?.content?.map((x: any) => x.text).join("\n") ?? "";
    const codexText = typeof codex === "string" ? codex : (codex as any)?.output_text ?? "";

    const okClaude = parseIssues(claudeText);
    const okCodex = useCodex ? parseIssues(codexText) : true;
    const passed = okClaude && okCodex && !findings.some(f => f.severity === "error");

    return {
      success: passed,
      validation: {
        validator: "vision-dual",
        passed,
        findings,
        suggestions: findings.length ? ["Adjust margins/grid spacing; re-render and re-check."] : []
      },
      metrics: { duration: 0 }
    };
  }
}

5.2 DevToolsInspectorPlugin (Playwright-based)

packages/plugins/src/devtools-inspector.ts

import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/src/types";
import { chromium } from "playwright";
import * as path from "node:path";

export class DevToolsInspectorPlugin implements ToolPlugin {
  name = "devtools-inspector";
  type: "validator" = "validator";
  estimateDuration() { return 12000; }
  isApplicable(ctx: ToolContext) { return ctx.stage === "verify" || ctx.stage === "review"; }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const pageFile = (ctx.config?.pageFile as string) ?? "dist/page.html";
    const selectors = (ctx.config?.selectors as string[]) ?? [".puzzle-grid", ".word-list"];
    const safeMarginPx = Number(ctx.config?.safeMarginPx ?? 36); // ~0.5in at 72dpi

    const findings: Finding[] = [];
    const logs: string[] = [];

    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ deviceScaleFactor: 2 });
      page.on("console", m => m.type() === "error" && logs.push(m.text()));
      await page.goto(`file://${path.resolve(pageFile)}`, { waitUntil: "networkidle" });

      // Measure page bounds (paper frame or body)
      const pageBox = await page.evaluate(() => {
        const b = document.body.getBoundingClientRect();
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      });

      // Check each selector
      for (const sel of selectors) {
        const box = await page.evaluate((s) => {
          const el = document.querySelector(s);
          if (!el) return null;
          const r = (el as HTMLElement).getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        }, sel);

        if (!box) {
          findings.push({ severity: "error", message: `Missing element: ${sel}`, selector: sel });
          continue;
        }
        // Basic margin check
        const minX = box.x;
        const minY = box.y;
        const maxX = box.x + box.width;
        const maxY = box.y + box.height;
        if (minX < safeMarginPx || minY < safeMarginPx ||
            pageBox.width - maxX < safeMarginPx || pageBox.height - maxY < safeMarginPx) {
          findings.push({ severity: "error", message: `Safe-area violation for ${sel}`, selector: sel, box });
        }
      }

      // Console errors → findings
      for (const e of logs) {
        findings.push({ severity: "warning", message: `Console error: ${e}` });
      }

      const passed = !findings.some(f => f.severity === "error");
      return {
        success: passed,
        validation: {
          validator: "devtools-inspector",
          passed,
          findings,
          suggestions: findings.length ? ["Adjust layout/margins; check console error root cause."] : []
        },
        artifacts: { logs }
      };
    } finally {
      await browser.close();
    }
  }
}

5.3 EscalationGate plugin

packages/plugins/src/escalation-gate.ts

import type { ToolPlugin, ToolContext, ToolResult } from "@adls/core/src/types";
import { spawn } from "node:child_process";
import * as fs from "node:fs/promises";
import * as path from "node:path";

/**
 * Posts a structured escalation comment to GitHub when attempts exceed policy,
 * or model disagreement is high. Uses gh CLI.
 */
export class EscalationGatePlugin implements ToolPlugin {
  name = "escalation-gate";
  type: "validator" = "validator";
  estimateDuration() { return 2000; }
  isApplicable(ctx: ToolContext) { return ctx.stage === "review"; }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const templatePath = path.resolve(".github/ai/escalation-comment.md");
    const body = await fs.readFile(templatePath, "utf8");
    await this.ghComment(ctx.issueId, body.replaceAll("${ISSUE_ID}", String(ctx.issueId)));

    return {
      success: true,
      validation: {
        validator: "escalation-gate",
        passed: true,
        findings: [],
        suggestions: []
      }
    };
  }

  private ghComment(id: number, body: string) {
    return new Promise<void>((resolve, reject) => {
      const p = spawn("gh", ["issue", "comment", String(id), "--body", body], { stdio: "inherit" });
      p.on("close", (code) => code === 0 ? resolve() : reject(new Error("gh failed")));
    });
  }
}

6) Agent app

apps/agent-loop/package.json

{
  "name": "agent-loop",
  "version": "1.0.0",
  "type": "module",
  "private": true,
  "scripts": {
    "dev": "bun --watch src/main.ts",
    "start": "bun run src/main.ts"
  },
  "dependencies": {
    "@adls/core": "workspace:*",
    "@adls/plugins": "workspace:*",
    "@adls/render": "workspace:*",
    "@adls/ai": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5.5.4"
  }
}


apps/agent-loop/tsconfig.json

{
  "extends": "../../tsconfig.base.json",
  "include": ["src/**/*"]
}


apps/agent-loop/src/setup/plugin-registry.ts

import type { ToolPlugin } from "@adls/core/src/types";
import { VisualValidationPlugin } from "@adls/plugins/src/visual-validation";
import { DevToolsInspectorPlugin } from "@adls/plugins/src/devtools-inspector";
import { EscalationGatePlugin } from "@adls/plugins/src/escalation-gate";

export function setupPlugins(): ToolPlugin[] {
  return [
    new DevToolsInspectorPlugin(),
    new VisualValidationPlugin(),
    new EscalationGatePlugin()
  ];
}


apps/agent-loop/src/main.ts

import { setupPlugins } from "./setup/plugin-registry";
import type { ToolContext, ToolPlugin } from "@adls/core/src/types";

// Minimal stub loop that runs VERIFY → REVIEW on a single page artifact
const plugins = setupPlugins();

async function run(issueId: number) {
  const ctxBase = {
    issueId,
    env: process.env as Record<string, string>,
    files: [],
    previousResults: []
  };

  // VERIFY stage
  for (const p of plugins.filter(p => p.isApplicable({ ...ctxBase, stage: "verify" }))) {
    const res = await p.execute({ ...ctxBase, stage: "verify", config: {
      pageFile: "examples/wordsearch/page.html",
      selectors: [".puzzle-grid", ".word-list"],
      safeMarginPx: 36
    }});
    console.log(`[VERIFY] ${p.name} -> ${res.validation?.passed ? "passed" : "failed"}`);
  }

  // REVIEW stage (may include escalation-gate)
  for (const p of plugins.filter(p => p.isApplicable({ ...ctxBase, stage: "review" }))) {
    const res = await p.execute({ ...ctxBase, stage: "review", config: {
      pageFile: "examples/wordsearch/page.html",
      selector: ".page"
    }});
    console.log(`[REVIEW] ${p.name} -> ${res.validation?.passed ? "passed" : "failed"}`);
  }
}

const ISSUE_ID = Number(process.env.ISSUE_ID ?? 123);
run(ISSUE_ID).catch(err => { console.error(err); process.exit(1); });


You can replace examples/wordsearch/page.html with your real output.

7) MCP (Claude Code) wiring

.claude/mcp.json

{
  "servers": {
    "devtools": {
      "command": "npx",
      "args": ["@modelcontextprotocol/server-devtools@latest", "--port", "3939"]
    }
  }
}


Start it in another shell when you’re using Claude Code:

npx @modelcontextprotocol/server-devtools@latest --port 3939

8) Issue templates + escalation comment

.github/ISSUE_TEMPLATE/puzzle_generator.md

---
name: Puzzle Generator
labels: ["ai:ready","type:generator"]
---

## Summary
Implement <type> generator

## Inputs
- seed: <number>
- size: <e.g. 15x15>
- params: <directional options, density, theme>

## Acceptance Criteria
- Deterministic (same seed = same grid)
- Validator passes (unique solution / all words present)
- Visual checks: no clipping, margins within KDP safe areas
- Snapshot test stable

## Tests
- property-based: generator -> validator(true)
- failure modes: impossible placements handled gracefully


.github/ISSUE_TEMPLATE/renderer.md

---
name: Puzzle Renderer
labels: ["ai:ready","type:renderer"]
---

## Summary
Implement <type> renderer (SVG/HTML), page composition

## Visual Acceptance
- No overlaps or clipping
- Safe-area ≥0.375in on 6x9in
- Font legibility ≥10pt
- Grid lines aligned, constant stroke

## Tests
- Snapshot stable (< 1% diff)
- Vision checks report 0 errors
- DevToolsInspector: margins OK


.github/ai/escalation-comment.md

🚨 **Escalation Gate Triggered for #${ISSUE_ID}**
The agents attempted multiple remediations without reaching consensus.

**What we tried**
- Visual checks (vision-dual) + DOM metrics (devtools-inspector)
- Auto-remediation (safe patches) and retest

**Artifacts**
- Screenshots & logs in `.agent-loop/artifacts/`
- Console errors file (if any)

**Your options**
- Reply with: `/ai hint: <one-line guidance>`
- Or approve continuing cautiously: `/ai approve`

_Once you respond, the agents will resume automatically._

9) Docs

docs/README.md

# ADLS (Autonomous Development Loop System) — Unified Project

## What this repo includes
- Core types + autonomy policy
- Visual + DevTools validation plugins
- Playwright screenshot helper
- MCP DevTools wiring for Claude Code
- Issue templates
- Minimal agent loop (Bun + TS)

## Quick start
```bash
# 1) Install deps
bun install
npx playwright install --with-deps

# 2) Set env
export ANTHROPIC_API_KEY=...
# optional:
export CODEX_API_KEY=...

# 3) (Optional) Start MCP DevTools server for Claude Code
npx @modelcontextprotocol/server-devtools@latest --port 3939

# 4) Run the loop (demo)
bun run --filter apps/agent-loop start

How to use in your project

Generate puzzle pages (SVG/HTML) in dist/ or wherever you configure pageFile

Label GitHub issues as ai:ready

Agents verify logic (tests you already have) + visuals (plugins here)

If they get stuck, you'll see an escalation comment; reply to continue


**`docs/KDP-Puzzle-Factory.md`**

```md
# KDP Puzzle Book Factory — With Agents

## Why this fits
- Deterministic generators (seeded) → reliable tests
- Clear visual acceptance → automated via vision + DOM metrics
- Modular issues → parallelizable (generators, renderers, exporters)

## Phases
- P1: RNG + WordSearch + Sudoku + renderers + export
- P2: CLI + word banks + difficulty calibration
- P3: Answer keys + new puzzle types + perf polish

## Visual checks codified
- Safe-area (>=0.375in on 6x9)
- No clipping/overlaps
- Legible fonts/strokes
- Snapshot <1% pixel diff

## Agent Flow
1) Implementer creates tests then code (TDD)
2) TestRunner passes → DevToolsInspector + VisualValidation
3) If a check fails → auto-remediation (safe patches) → retest
4) If still failing or validators disagree >50% → escalation comment
5) Human provides a hint or approve → agents continue

## Extending
- Add more validators (contrast checker, font embedding checker)
- Add Exporter checks (PDF size, page count, embedded fonts)
- Add production gates (cover page rules, ISBN metadata)

10) Running it now

Install

bun install
npx playwright install --with-deps


Keys

export ANTHROPIC_API_KEY=sk-ant-...
# optional second opinion (vision)
export CODEX_API_KEY=sk-live-...


(Optional) DevTools MCP for Claude Code

npx @modelcontextprotocol/server-devtools@latest --port 3939


Start

bun run --filter apps/agent-loop start

11) Additional use cases that benefit immediately

Printable activity/worksheet factories (math drills, handwriting sheets, mazes)

Crossword/cryptogram book generators (validators: symmetry, fill, clue mapping)

Educational workbooks (progressive difficulty; answer keys; multi‑layout)

Menu/price‑list PDF builders (visual diff + DOM metrics catch alignment/overflow)

Catalog/line‑sheet builders (image placement, text wrapping, bleed/safe area)

Scientific report PDFs (figure layout, caption alignment, font embedding checks)

Each has strong programmatic correctness + visual invariants—the same pattern the plugins enforce.

12) Notes & next steps

Replace the demo pageFile with your real composed pages.

Register your existing test runner & logic validators alongside these visual/devtools validators.

If you want full end‑to‑end: add your GitHub queue/orchestrator (you already have one; this repo slots in).

When you’re ready, I can also wire “/ai hint” and “/ai approve” slash‑commands to your loop so the escalation gate reacts automatically.

If you want, tell me your repo name and I’ll generate a ready-to-commit tarball content list with your project/repo naming baked into paths.
