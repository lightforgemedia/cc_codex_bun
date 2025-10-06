# Implementation Guide - Step-by-Step

**Status:** Phase 1 - VERIFY/REVIEW validation plugins
**Estimated total time:** 4-5 hours (including setup and testing)
**Last updated:** 2025-10-06

---

## Prerequisites (15-20 min)

### 1. Install Dependencies
```bash
# Bun runtime
brew install oven-sh/bun/bun
bun --version  # Should be v1.0+

# Codex CLI
brew install codex
codex --version  # Should be codex-cli 0.42.0

# GitHub CLI
brew install gh
gh --version

# Playwright (after Bun workspace setup)
npx playwright install --with-deps
```

### 2. Authentication
```bash
# Codex CLI (stores token in ~/.codex/config.toml)
codex login
# Follow prompts, paste API key when asked

# Verify Codex auth
cat ~/.codex/config.toml | head -5
# Should show: model = "gpt-5-codex"

# GitHub CLI
gh auth login
# Choose: GitHub.com, HTTPS, authenticate via browser
gh auth status
# Should show: ✓ Logged in to github.com

# Set default repo (do this after creating GitHub repo)
# gh repo set-default <owner/repo>
```

### 3. Environment Variables
```bash
# Add to ~/.zshrc or ~/.bashrc
cat >> ~/.zshrc <<'EOF'
export ANTHROPIC_API_KEY=sk-ant-...
export CODEX_API_KEY=sk-codex-...
export CLAUDE_VISION_MODEL=claude-3-5-sonnet-latest
EOF

# Reload shell
source ~/.zshrc

# Verify
echo $ANTHROPIC_API_KEY  # Should show key
echo $CODEX_API_KEY      # Should show key
```

### 4. Create Workspace
```bash
cd /Users/tawawhite/TRADING/cc_codex_bun
mkdir -p .codex-rollouts notes/codex examples/wordsearch
ls -la  # Verify directories created
```

---

## Step 1: Root Workspace Setup (10 min)

### 1.1 Create Root package.json
```bash
cat > package.json <<'EOF'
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
    "render": "bun run packages/render/src/cli.ts",
    "validate": "bun run --filter apps/agent-loop start",
    "postinstall": "npx playwright install --with-deps || true"
  },
  "devDependencies": {
    "typescript": "^5.5.4",
    "@types/node": "^20.12.12",
    "playwright": "^1.47.0"
  }
}
EOF
```

### 1.2 Create tsconfig.base.json
```bash
cat > tsconfig.base.json <<'EOF'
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
EOF
```

### 1.3 Install Dependencies
```bash
bun install
# Should install TypeScript, Playwright, etc.
```

---

## Step 2: Core Types Package (15 min)

### 2.1 Create Package Structure
```bash
mkdir -p packages/core/src
```

### 2.2 packages/core/package.json
```bash
cat > packages/core/package.json <<'EOF'
{
  "name": "@adls/core",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    "./types": "./src/types.ts",
    "./policy": "./src/policy.ts"
  },
  "devDependencies": {
    "typescript": "^5.5.4"
  }
}
EOF
```

### 2.3 packages/core/src/types.ts
**Copy from doc2.md lines 114-162:**

```typescript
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
```

### 2.4 packages/core/src/policy.ts
**Copy from doc2.md lines 167-193:**

```typescript
export interface AutonomyPolicy {
  maxAutonomousChanges: number;
  requireHumanApproval: string[];
  autoMergeConditions: {
    minTestCoverage: number;
    maxRiskScore: number;
    requiredValidators: string[];
  };
  escalation: {
    attemptLimit: number;
    conflictDisagreement: number;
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
```

---

## Step 3: AI Wrappers Package (20 min)

### 3.1 Create Package
```bash
mkdir -p packages/ai/src
```

### 3.2 packages/ai/package.json
```bash
cat > packages/ai/package.json <<'EOF'
{
  "name": "@adls/ai",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    "./claude": "./src/claude.ts",
    "./codex": "./src/codex.ts"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.25.0"
  }
}
EOF
```

### 3.3 Install Anthropic SDK
```bash
bun add @anthropic-ai/sdk --cwd packages/ai
```

### 3.4 packages/ai/src/claude.ts
**Copy from doc2.md lines 215-231:**

```typescript
import Anthropic from "@anthropic-ai/sdk";
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

export async function claudeVisionAnalyzePng(pngBase64: string, prompt: string) {
  const msg = await anthropic.messages.create({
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
  return msg;
}
```

### 3.5 packages/ai/src/codex.ts
**Copy from doc2.md lines 236-280:**

```typescript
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
```

**Note:** Codex CLI must be authenticated (`codex login`) before this code will work.

---

## Step 4: Playwright Renderer Package (25 min)

### 4.1 Create Package
```bash
mkdir -p packages/render/src
```

### 4.2 packages/render/package.json
```bash
cat > packages/render/package.json <<'EOF'
{
  "name": "@adls/render",
  "version": "1.0.0",
  "type": "module",
  "exports": "./src/screenshot.ts",
  "dependencies": {
    "playwright": "^1.47.0"
  }
}
EOF
```

### 4.3 packages/render/src/screenshot.ts
**Copy from doc2.md lines 299-335:**

```typescript
import { chromium } from "playwright";
import * as fs from "node:fs/promises";
import * as path from "node:path";

export async function renderFileToPng(inputPath: string, selector?: string): Promise<Buffer> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    const full = path.resolve(inputPath);
    await page.goto(`file://${full}`, { waitUntil: "networkidle" });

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
```

### 4.4 packages/render/src/cli.ts (NEW - for testing)
```typescript
#!/usr/bin/env bun
import { renderFileToPng } from "./screenshot";
import * as fs from "node:fs/promises";

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Usage: bun run render <html-file> [selector]");
  process.exit(1);
}

const [inputPath, selector] = args;
console.log(`Rendering: ${inputPath}${selector ? ` (selector: ${selector})` : ""}`);

try {
  const buf = await renderFileToPng(inputPath, selector);
  const outPath = inputPath.replace(/\.html$/, ".png");
  await fs.writeFile(outPath, buf);
  console.log(`✓ Saved to: ${outPath} (${buf.length} bytes)`);
} catch (error) {
  console.error(`✗ Error:`, error);
  process.exit(1);
}
```

**Test:**
```bash
# Create test fixture first (see Step 5)
bun run render examples/wordsearch/page.html
# Should output: examples/wordsearch/page.png
```

---

## Step 5: Test Fixture (5 min)

### 5.1 Create Simple Puzzle Page
```bash
cat > examples/wordsearch/page.html <<'EOF'
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body {
    width: 6in;
    height: 9in;
    margin: 0;
    padding: 0;
    font-family: Arial, sans-serif;
  }
  .page {
    width: 100%;
    height: 100%;
    padding: 0.5in;
    box-sizing: border-box;
    background: white;
  }
  .puzzle-grid {
    border: 2px solid black;
    padding: 10px;
    margin: 0.5in 0;
    font-family: monospace;
    font-size: 14pt;
    line-height: 1.5;
  }
  .word-list {
    margin-top: 20px;
    font-size: 12pt;
  }
  .title {
    text-align: center;
    font-size: 18pt;
    font-weight: bold;
    margin-bottom: 20px;
  }
</style>
</head>
<body>
<div class="page">
  <div class="title">Word Search: Animals</div>
  <div class="puzzle-grid">
    C A T B I R D F<br>
    D O G H O R S E<br>
    F I S H L I O N<br>
    B E A R T I G E<br>
  </div>
  <div class="word-list">
    <strong>Find these words:</strong><br>
    CAT, DOG, FISH, BEAR, BIRD, HORSE, LION, TIGER
  </div>
</div>
</body>
</html>
EOF
```

### 5.2 Test Rendering
```bash
bun run render examples/wordsearch/page.html
ls -lh examples/wordsearch/page.png
# Should show PNG file created
```

---

## Step 6: Validation Plugins Package (60 min)

### 6.1 Create Package
```bash
mkdir -p packages/plugins/src
```

### 6.2 packages/plugins/package.json
```bash
cat > packages/plugins/package.json <<'EOF'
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
EOF
```

### 6.3 Visual Validation Plugin
**See doc2.md lines 361-425 - Copy complete implementation**

### 6.4 DevTools Inspector Plugin
**See doc2.md lines 431-505 - Copy complete implementation**

### 6.5 Escalation Gate Plugin
**See doc2.md lines 511-548 - Copy complete implementation**

---

## Step 7: Agent Loop App (20 min)

### 7.1 Create App Structure
```bash
mkdir -p apps/agent-loop/src/setup
```

### 7.2 apps/agent-loop/package.json
**See doc2.md lines 554-572**

### 7.3 apps/agent-loop/tsconfig.json
**See doc2.md lines 577-580**

### 7.4 apps/agent-loop/src/setup/plugin-registry.ts
**See doc2.md lines 585-596**

### 7.5 apps/agent-loop/src/main.ts
**See doc2.md lines 601-636**

---

## Step 8: Validation Tests (30 min)

### Test 1: Playwright Rendering
```bash
bun run render examples/wordsearch/page.html
open examples/wordsearch/page.png  # Verify visually
```

### Test 2: Claude Vision (Manual)
```bash
# Create test script
cat > test-claude-vision.ts <<'EOF'
import { claudeVisionAnalyzePng } from "./packages/ai/src/claude";
import * as fs from "node:fs";

const png = fs.readFileSync("examples/wordsearch/page.png");
const b64 = png.toString("base64");

const result = await claudeVisionAnalyzePng(b64, "Describe what you see in this image.");
console.log(JSON.stringify(result, null, 2));
EOF

bun run test-claude-vision.ts
# Should show Claude's analysis
```

### Test 3: Full Agent Loop
```bash
export ISSUE_ID=123
bun run start

# Expected output:
# [VERIFY] devtools-inspector -> passed/failed
# [VERIFY] visual-validation -> passed/failed
# [REVIEW] visual-validation -> passed/failed
# [REVIEW] escalation-gate -> passed (if needed)
```

### Test 4: Disagreement Detection
```bash
# Modify fixture to create ambiguous case
# Or set CODEX_CLI_DISABLED=true to force single-model check
export CODEX_CLI_DISABLED=false
bun run start

# Check for escalation comment posted
gh issue list --limit 5
```

---

## Troubleshooting

### Codex CLI errors
```bash
# "failed to initialize rollout recorder"
mkdir -p .codex-rollouts
ls -ld .codex-rollouts  # Must be writable

# "codex: command not found"
which codex
# If not found: brew install codex

# "authentication required"
codex login
cat ~/.codex/config.toml  # Verify token stored
```

### Playwright errors
```bash
# "browser not found"
npx playwright install --with-deps

# "timeout waiting for selector"
# Check HTML fixture has correct selectors: .puzzle-grid, .word-list
```

### GitHub errors
```bash
# "gh: command not found"
brew install gh

# "authentication required"
gh auth login
gh auth status

# "repository not found"
gh repo set-default <owner/repo>
```

---

## Success Criteria Checklist

- [ ] All packages created and `bun install` succeeds
- [ ] Playwright renders fixture to PNG
- [ ] Claude Vision analyzes PNG and returns JSON
- [ ] Codex Vision analyzes PNG (if enabled)
- [ ] Both visions compared, findings parsed
- [ ] DevTools inspector measures margins correctly (≥36px = 0.5in)
- [ ] Console errors detected and logged
- [ ] Escalation comment posted when validators disagree
- [ ] Full VERIFY → REVIEW loop runs end-to-end
- [ ] No errors in `.agent-loop/artifacts/console-errors.log`

---

## Time Summary

| Step | Task | Estimated Time | Notes |
|------|------|----------------|-------|
| 0 | Prerequisites | 15-20 min | One-time setup |
| 1 | Root workspace | 10 min | package.json, tsconfig |
| 2 | Core types | 15 min | Copy from doc2.md |
| 3 | AI wrappers | 20 min | Install SDK, copy code |
| 4 | Playwright renderer | 25 min | Includes CLI wrapper |
| 5 | Test fixture | 5 min | Simple HTML page |
| 6 | Validation plugins | 60 min | Three plugins |
| 7 | Agent loop | 20 min | Main orchestrator |
| 8 | Validation tests | 30 min | Manual testing |
| **Total** | **4-5 hours** | Includes buffer for debugging |

---

## Next Steps After Phase 1

Once validation plugins work:

1. **Add Queue & State Machine** (Phase 2)
   - `packages/core/src/queue.ts` - Issue queue with priority
   - `packages/core/src/state-machine.ts` - Full 7-state lifecycle
   - **Prerequisites:** SQLite schema for issue persistence

2. **Add Rollback Manager** (Phase 3)
   - `packages/core/src/rollback.ts` - Git snapshots + auto-rollback
   - **Prerequisites:** Test coverage tracking, git integration

3. **Add Feedback Loop** (Phase 3)
   - `packages/feedback/src/learning.ts` - Pattern extraction
   - **Prerequisites:** Attempt history database (SQLite)

4. **Add PLAN/IMPLEMENT/INTEGRATE Stages** (Phase 4)
   - **Prerequisites:** Code generation plugins, PR creation logic

---

## References

- **DEV_PLAN.md:** Comprehensive guide
- **DEV_PLAN_CODEX_VALIDATION.md:** Codex CLI commands & patterns
- **doc2.md:** Source code for all implementations
- **CLAUDE.md:** Project context
