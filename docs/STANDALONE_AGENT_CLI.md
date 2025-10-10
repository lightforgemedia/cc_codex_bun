# Standalone Agent Loop CLI (Local Build)

Use this guide to produce a portable Agent Loop CLI bundle on your machine without publishing artifacts.

## Build the Bundle

```bash
# From repo root
bun run package:agent
```

This generates `dist/agent-loop/` containing:

- `agent-loop` (or `agent-loop.exe` on Windows) — compiled Bun binary
- `template/` — starter workspace scaffold (includes an empty `.agent-loop/` directory and usage README)
- `README.md` — quick usage notes

## Bootstrap a Workspace

```bash
mkdir ~/agent-workspaces
cp -R dist/agent-loop/template ~/agent-workspaces/puzzle-validator
cp dist/agent-loop/agent-loop ~/agent-workspaces/puzzle-validator/
cd ~/agent-workspaces/puzzle-validator
chmod +x agent-loop      # macOS/Linux only (binary is already executable on creation)
```

Ensure prerequisites are installed on the host:

- Bun ≥ 1.2
- Playwright browsers (`bun x playwright install chromium`)
- Codex CLI configured for `gpt-5-codex`
- Claude API credentials (see `CLAUDE.md`)

## Run a Validation

```bash
# Example: validate pages/sample.html as issue #42
./agent-loop pages/sample.html 42
```

Artifacts (screenshots, findings, combined reports, logs) will be written under `.agent-loop/`.

## Updating the Bundle

Any time the orchestrator or plugins change, regenerate the bundle:

```bash
bun run package:agent
```

Distribute the refreshed `dist/agent-loop/` directory or copy just the binary/template to your target machine.
