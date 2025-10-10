# Agent Loop CLI Template

This scaffold gives you the minimum directory layout the Agent Loop binary expects when you run it outside the monorepo.

## Quick Start

1. Copy this directory into a new workspace:
   ```bash
   cp -R template my-agent-workspace
   cd my-agent-workspace
   ```
2. Ensure required tooling is available:
   - Bun ≥ 1.2 on your PATH
   - Playwright browsers installed (`bun x playwright install chromium`)
   - Codex CLI configured with the `gpt-5-codex` model
   - Claude API credentials for planner/review stages (see `docs/CLAUDE.md`)
3. Create or drop your HTML puzzle files under a `pages/` (or similar) directory.
4. Run the binary from this workspace:
   ```bash
   /path/to/agent-loop ./pages/sample.html 42
   ```
   The CLI will create validation artifacts under `.agent-loop/`.

## Directory Notes

- `.agent-loop/` — runtime state, artifacts, validation reports. Keep this directory in place so the CLI can write outputs.
- `docs/` — put your project-specific specs or PRDs here; link to them from issue metadata if you feed the orchestrator.
- `README.md` — extend with project-specific setup reminders.

Adjust or expand the template to match the conventions of the project you are validating. The binary only requires that `.agent-loop/` exists and is writable; everything else is for your convenience.
