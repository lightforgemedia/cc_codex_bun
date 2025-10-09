# Creating a Project with ADLS Validation

This guide walks you through creating a new project that uses ADLS (Autonomous Development Loop System) validation, based on the successful sudoku generator implementation.

## Prerequisites

1. **Required:**
   - Bun installed (`curl -fsSL https://bun.sh/install | bash`)
   - Playwright installed (`npx playwright install --with-deps`)
   - Claude Code CLI authenticated (Max plan)

2. **One-time setup:**
   ```bash
   # Accept Claude Code terms (required once per machine)
   claude
   # Follow prompts to accept updated privacy policy
   ```

3. **Verify setup:**
   ```bash
   # Test Claude CLI works
   claude -p "echo OK"
   # Should output "OK" without errors

   # Check Playwright
   npx playwright --version
   ```

## Project Structure

All validated projects should follow this structure:

```
examples/your-project/
├── src/
│   ├── generator.ts      # Core logic
│   ├── renderer.ts       # HTML/output generation
│   └── cli.ts           # Command-line interface
├── tests/
│   └── generator.test.ts # Test suite
├── package.json         # Must include "test" and "type-check" scripts
└── tsconfig.json        # TypeScript configuration
```

## Step-by-Step Guide

### 1. Create Project Directory

```bash
# From project root (/Users/.../cc_codex_bun/)
mkdir -p examples/your-project/src
mkdir -p examples/your-project/tests
```

### 2. Create package.json

```json
{
  "name": "@adls/your-project",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "test": "bun test",
    "type-check": "tsc --noEmit"
  },
  "devDependencies": {
    "@types/bun": "latest",
    "typescript": "^5.0.0"
  }
}
```

**Required scripts:**
- `test`: Must run your test suite (Bun, Jest, Vitest, etc.)
- `type-check`: Must run TypeScript compiler in check mode

### 3. Create tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "lib": ["ES2022"],
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "types": ["bun-types"]
  },
  "include": ["src/**/*", "tests/**/*"],
  "exclude": ["node_modules"]
}
```

### 4. Implement Your Generator

**src/generator.ts** - Core logic with deterministic behavior:

```typescript
/**
 * Key principles:
 * - Use seeded RNG for determinism (same seed = same output)
 * - Export testable functions
 * - Keep logic separate from rendering
 */

export interface YourOutput {
  data: any;
  seed: number;
}

export function generate(seed: number): YourOutput {
  // Your generation logic
  return { data: {}, seed };
}
```

### 5. Implement Renderer

**src/renderer.ts** - Generate KDP-compatible HTML:

```typescript
/**
 * KDP Print Requirements:
 * - Page size: 6×9 inch = 432×648px @ 72dpi
 * - Safe margins: ≥0.375 inch (27px) on all sides
 * - Recommended: 0.5 inch (36px) margins
 */

export interface RenderOptions {
  pageWidth?: number;   // Default: 432px
  pageHeight?: number;  // Default: 648px
  marginSize?: number;  // Default: 36px
}

export function renderHTML(output: YourOutput, options: RenderOptions = {}): string {
  const { pageWidth = 432, pageHeight = 648, marginSize = 36 } = options;

  const contentWidth = pageWidth - (marginSize * 2);
  const contentHeight = pageHeight - (marginSize * 2);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Project</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Arial', sans-serif;
      background: white;
    }

    /* KDP 6x9 inch page at 72dpi = 432x648px */
    .page {
      width: ${pageWidth}px;
      height: ${pageHeight}px;
      background: white;
      position: relative;
      page-break-after: always;
    }

    /* Safe margin ≥0.375in (27px) all sides */
    .content {
      position: absolute;
      top: ${marginSize}px;
      left: ${marginSize}px;
      right: ${marginSize}px;
      bottom: ${marginSize}px;
      width: ${contentWidth}px;
      height: ${contentHeight}px;
    }

    /* Your styles here */
  </style>
</head>
<body>
  <div class="page">
    <div class="content">
      <!-- Your content here -->
    </div>
  </div>
</body>
</html>`;
}
```

### 6. Create CLI

**src/cli.ts** - Command-line interface:

```typescript
#!/usr/bin/env bun

import { writeFileSync } from "fs";
import { generate } from "./generator";
import { renderHTML } from "./renderer";

const args = process.argv.slice(2);
const seed = parseInt(args[0]) || Math.floor(Math.random() * 1000000);
const outputPath = args[1] || "./output.html";

console.log("Generating...");
console.log(`  Seed: ${seed}`);

const output = generate(seed);
const html = renderHTML(output);

writeFileSync(outputPath, html);
console.log(`✓ Written to: ${outputPath}`);
```

Make it executable:
```bash
chmod +x src/cli.ts
```

### 7. Write Tests

**tests/generator.test.ts** - Comprehensive test coverage:

```typescript
import { describe, test, expect } from "bun:test";
import { generate } from "../src/generator";

describe("Generator", () => {
  test("generates output", () => {
    const output = generate(42);
    expect(output).toBeDefined();
    expect(output.seed).toBe(42);
  });

  test("same seed produces same output (determinism)", () => {
    const output1 = generate(99999);
    const output2 = generate(99999);

    expect(output1).toEqual(output2);
  });

  test("different seeds produce different output", () => {
    const output1 = generate(1);
    const output2 = generate(2);

    expect(output1).not.toEqual(output2);
  });

  // Add more tests for your specific logic
});
```

### 8. Install Dependencies

```bash
cd examples/your-project
bun install
```

### 9. Run Validation

**All validation commands must be run from the project root** (`/Users/.../cc_codex_bun/`):

```bash
# Return to project root
cd /Users/.../cc_codex_bun

# TypeScript + Test Validation
bun apps/agent-loop/src/validate-code-project.ts examples/your-project 100

# Generate HTML output
bun examples/your-project/src/cli.ts 42 examples/your-output.html

# Visual Validation (Claude vision + DevTools)
CODEX_CLI_DISABLED=true GITHUB_ESCALATION_DISABLED=true \
  bun apps/agent-loop/src/main.ts examples/your-output.html 101
```

## Validation Reports

After running validation, check these locations:

```bash
# Code validation report
.agent-loop/validation-reports/issue-100-combined.md

# Visual validation report
.agent-loop/validation-reports/issue-101-combined.md

# Screenshots
.agent-loop/artifacts/101-screenshot.png

# Raw findings
.agent-loop/artifacts/101-findings.json
```

## Common Issues

### Issue: "Module not found"

**Cause:** Running validation commands from wrong directory

**Fix:**
```bash
# Always run from project root
cd /Users/.../cc_codex_bun
bun apps/agent-loop/src/validate-code-project.ts examples/your-project 100
```

### Issue: "ENOENT: no such file or directory, open '.../docs/prompts/...'"

**Cause:** Working directory (CWD) is not project root

**Fix:** Same as above - run from project root

### Issue: "Claude Code process exited with code 1"

**Cause:** Terms acceptance required

**Fix:**
```bash
# Run Claude interactively once per machine
claude
# Accept updated terms, then validation will work
```

### Issue: Visual validation finds bugs

**This is expected!** The validator is working correctly. Examples:
- Bottom cut off → Reduce top margin or content height
- Grid lines inconsistent → Use uniform border thickness
- Margins too small → Increase from 27px to 36px (0.5 inch)

Fix the renderer based on feedback, regenerate HTML, and re-validate.

## Best Practices

### 1. Deterministic Generation
Always use seeded RNG so the same seed produces identical output:

```typescript
// Good ✅
export function generate(seed: number): Output {
  const rng = new SeededRandom(seed);
  return { data: rng.generate(), seed };
}

// Bad ❌
export function generate(): Output {
  return { data: Math.random() }; // Not reproducible!
}
```

### 2. Separate Logic from Rendering
Keep generation logic separate from HTML rendering:

```typescript
// generator.ts - Pure logic, no HTML
export function generate(seed: number): Data { ... }

// renderer.ts - Only HTML generation
export function renderHTML(data: Data): string { ... }
```

### 3. KDP Margins
Always respect safe margins to avoid print clipping:

```typescript
const SAFE_MARGIN_PX = 36; // 0.5 inch at 72dpi
const MIN_MARGIN_PX = 27;  // 0.375 inch minimum
```

### 4. Test Coverage
Aim for comprehensive test coverage:

```typescript
describe("Your Generator", () => {
  test("determinism");         // Same seed = same output
  test("validity");            // Output is valid/solvable
  test("edge cases");          // Empty, full, boundary values
  test("error handling");      // Invalid inputs
});
```

### 5. Validation Workflow
Follow the bug → fix → re-validate loop:

1. Run validation
2. If FAIL: Read report, identify issues
3. Fix renderer/generator
4. Regenerate output
5. Re-validate with new issue number
6. Repeat until PASS

## Example: Sudoku Generator

See the complete working example:

```bash
# Code
examples/sudoku-generator/src/generator.ts
examples/sudoku-generator/src/renderer.ts
examples/sudoku-generator/tests/generator.test.ts

# Reports
.agent-loop/validation-reports/issue-200-combined.md  # Code: PASS
.agent-loop/validation-reports/issue-201-combined.md  # Visual: FAIL (bugs found)
.agent-loop/validation-reports/issue-202-combined.md  # Visual: PASS (bugs fixed)

# Documentation
docs/SUDOKU_GENERATOR_ISSUES.md
```

## Next Steps

After your project validates successfully:

1. **Generate more puzzles:**
   ```bash
   for i in {1..100}; do
     bun examples/your-project/src/cli.ts $i output/page-$i.html
   done
   ```

2. **Combine into book:**
   Concatenate HTML pages or convert to PDF

3. **Validate another puzzle type:**
   Build crossword, word search, etc. using same workflow

4. **Automate with CI/CD:**
   Add GitHub Actions workflow for automated validation

## Getting Help

- **Issue tracker:** Document UX problems in `docs/PROJECT_NAME_ISSUES.md`
- **Examples:** See `examples/sudoku-generator/` for working reference
- **Documentation:** Read `docs/SUDOKU_GENERATOR_ISSUES.md` for lessons learned

---

*Last updated: October 8, 2025*
