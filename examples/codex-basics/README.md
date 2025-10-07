# Codex CLI Basics

**What this shows:** Codex CLI responding to prompts and generating code

**Prerequisites:** Issue #1 complete (Codex CLI installed and authenticated)

## What You'll See

- Codex CLI executing prompts
- Different output modes (text, JSON)
- Stdin input handling
- Code generation capabilities

## Run the Demo

```bash
# From project root
./examples/codex-basics/run.sh
```

## Expected Output

```
✅ Test 1: Basic prompt
Response: Hello! I'm Codex CLI running successfully.

✅ Test 2: JSON output
{"status":"ok","model":"gpt-5-codex"}

✅ Test 3: Code generation from stdin
Generated TypeScript interface for ValidationResult

✅ Test 4: Context-aware response
Analysis: This is a word search puzzle validation system...
```

## Manual Testing

```bash
# Basic execution
codex exec \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Write a haiku about autonomous agents"

# JSON output
codex exec --json \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Return JSON: {demo: 'working', model: 'gpt-5-codex'}"

# Stdin input
echo "Generate a TypeScript type for a KDP puzzle page" | codex exec \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check -
```

## What This Proves

- ✅ Codex CLI is working
- ✅ gpt-5-codex model is accessible
- ✅ Can generate code on demand
- ✅ Foundation for cross-agent validation (Issue #7)
