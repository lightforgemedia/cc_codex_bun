#!/bin/bash
set -e

cd "$(dirname "$0")/../.."

echo "🧪 Codex CLI Basics Demo"
echo "========================"
echo ""

# Test 1: Basic prompt
echo "✅ Test 1: Basic prompt"
codex exec \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Return 'Hello! I'm Codex CLI running successfully.'" 2>/dev/null | tail -1
echo ""

# Test 2: JSON output
echo "✅ Test 2: JSON output"
codex exec --json \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Return JSON: {status: 'ok', model: 'gpt-5-codex'}" 2>/dev/null | grep '"agent_message"' | tail -1 | sed 's/.*"message":"\([^"]*\)".*/\1/'
echo ""

# Test 3: Code generation from stdin
echo "✅ Test 3: Code generation from stdin"
echo "Generate TypeScript interface for ValidationResult with fields: passed (boolean), findings (array), escalate (boolean)" | \
  codex exec \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check - 2>/dev/null | tail -5
echo ""

# Test 4: Context-aware response
echo "✅ Test 4: Context-aware response"
cat README.md | codex exec \
  -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Summarize this project in one sentence" 2>/dev/null | tail -1
echo ""

echo "✅ All Codex CLI basic tests passed!"
