# ADLS Agent Loop Orchestrator

Main application that runs the VERIFY→REVIEW validation workflow for KDP puzzle pages.

## What It Does

Coordinates validation plugins in sequence:

1. **VERIFY Stage:**
   - Renders HTML to PNG screenshot
   - Runs VisualValidationPlugin (Claude vision analysis)
   - Runs DevToolsInspectorPlugin (Playwright DOM inspection)

2. **REVIEW Stage:**
   - Runs EscalationGatePlugin (posts to GitHub on errors)
   - Saves artifacts
   - Determines exit code

## Prerequisites

Before running the orchestrator:

```bash
# 1. Install Playwright browsers (one-time setup)
cd ../..  # Return to project root
./scripts/setup-playwright.sh

# 2. Ensure dependencies installed
bun install
```

## Usage

```bash
bun run start <html-file> <issue-number>
```

**Example:**

```bash
# Valid fixture (should pass)
bun run start ../../examples/wordsearch/page.html 999

# Invalid fixture (should fail and escalate)
bun run start ../../examples/wordsearch/bad-margins.html 998
```

## Environment Variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `CODEX_CLI_DISABLED` | `false` | Skip Codex validation (Claude only) |
| `GITHUB_ESCALATION_DISABLED` | `false` | Skip GitHub posting |

**Example with flags:**

```bash
# Claude-only mode, no GitHub posting
CODEX_CLI_DISABLED=true GITHUB_ESCALATION_DISABLED=true \
  bun run start ../../examples/wordsearch/page.html 999
```

## Exit Codes

- **0** = Validation passed (no errors)
- **1** = Validation failed (errors detected)
- **2** = Escalated to GitHub (human review required)

## Artifacts

Generated in `.agent-loop/artifacts/`:

- `<issue>-screenshot.png` - Rendered page screenshot
- `<issue>-findings.json` - All validation findings
- `<issue>.log` - Execution log
- `<issue>-error.log` - Error details (if failed)

## Example Output

```
🔍 Processing issue #999...
📄 HTML file: examples/wordsearch/page.html

📸 Rendering screenshot...
   ✓ Screenshot rendered (94662 bytes)

🔬 Running VisualValidationPlugin...
   ✓ Visual validation passed (7055ms)
     [INFO] Grid lines are crisp and evenly spaced

🔧 Running DevToolsInspectorPlugin...
   ✓ DOM inspection passed (640ms)
     [INFO] Page dimensions correct: 432×648px
     [INFO] puzzle-grid margins OK: min 40px

📋 Running EscalationGatePlugin...
   ✓ Escalation not needed (1ms)

💾 Saving artifacts...
   ✓ Screenshot: .agent-loop/artifacts/999-screenshot.png
   ✓ Findings: .agent-loop/artifacts/999-findings.json
   ✓ Log: .agent-loop/artifacts/999.log

⏱️  Total duration: 8616ms

✅ Validation passed!
```

## Troubleshooting

**"Module not found" errors:**
- Run from project root: `cd /path/to/cc_codex_bun`
- Or use absolute paths to the script

**Playwright errors:**
- Run `../../scripts/setup-playwright.sh` from this directory
- See main [README.md](../../README.md#troubleshooting) for details

**No artifacts created:**
- Check that `.agent-loop/artifacts/` directory exists
- It will be created automatically on first run
