# Codex Performance Tuning

## Overview

The Codex CLI's `gpt-5-codex` model supports adjustable reasoning effort, which trades speed for code quality. This document explains how to tune performance for different use cases.

## Current Configuration

**Default settings** (as of Phase 2C):
- **Model**: `gpt-5-codex` (only supported model as of Oct 2025)
- **Timeout**: 600s (10 minutes) - set in `packages/ai/src/codex.ts:13`
- **Reasoning Effort**: `high` (set in `~/.codex/config.toml`)

## Reasoning Effort Levels

Located in `~/.codex/config.toml`:

```toml
model = "gpt-5-codex"
model_reasoning_effort = "high"  # Options: "low", "medium", "high"
```

### Performance Characteristics

| Effort Level | Speed | Quality | Use Case |
|--------------|-------|---------|----------|
| `low` | ~60-90s | Basic | Simple CRUD, boilerplate, configuration files |
| `medium` | ~120-180s | Good | Standard features, moderate complexity |
| `high` | ~300-600s | Excellent | Complex algorithms, generators, multi-file systems |

### When to Use Each Level

**`low`** - Fast prototyping:
- Package.json, tsconfig.json
- Simple type definitions
- Basic CLI interfaces
- README files

**`medium`** - Production code (recommended default):
- Standard business logic
- API endpoints
- React components
- Most day-to-day development

**`high`** - Complex systems (current default):
- Algorithmic code (crossword generators, solvers)
- Multi-file architectures
- Performance-critical code
- Novel problem domains

## How to Change Reasoning Effort

### Option 1: Global Config (Persistent)

Edit `~/.codex/config.toml`:

```bash
# Open config in editor
code ~/.codex/config.toml

# Change line:
model_reasoning_effort = "medium"  # or "low"
```

**Effect**: All future Codex calls use the new setting.

### Option 2: Per-Command Override (One-Time)

```bash
codex exec \
  --model gpt-5-codex \
  -c model_reasoning_effort=medium \
  --experimental-json \
  "Generate a simple CLI tool"
```

**Effect**: Only this command uses the override.

### Option 3: Environment Variable (Session)

```bash
export CODEX_REASONING_EFFORT=medium
bun scripts/test-codex-integration.ts
```

**Note**: Requires code change in `packages/ai/src/codex.ts` to read this env var.

## Timeout Guidelines

Timeouts in `packages/ai/src/codex.ts:13`:

```typescript
async function runCodexExec(args: string[], stdin?: string, timeoutMs: number = 600000)
```

**Recommended timeouts by reasoning effort**:

| Effort | Simple Task (1-3 files) | Complex Task (5-10 files) |
|--------|-------------------------|---------------------------|
| `low` | 120s (2 min) | 240s (4 min) |
| `medium` | 180s (3 min) | 360s (6 min) |
| `high` | 300s (5 min) | 600s (10 min) |

## Performance Testing Results

### Crossword Generator (8 files, complexity 7/10)

| Reasoning Effort | Time | Result |
|------------------|------|--------|
| `high` | ~320-600s | ⏱️ Times out at 320s, needs 600s |
| `medium` | ~180-240s | ✅ Expected to complete (not tested) |
| `low` | ~90-120s | ⚠️ May produce lower-quality code |

### Sudoku Generator (5 files, complexity 5/10)

| Reasoning Effort | Time | Result |
|------------------|------|--------|
| `high` | ~240-360s | ✅ Completes with excellent code |
| `medium` | ~120-180s | ✅ Completes with good code |
| `low` | ~60-90s | ⚠️ May miss edge cases |

## Recommended Workflow

### Development Phase
Use `medium` for faster iteration:

```toml
model_reasoning_effort = "medium"
```

### Pre-Production Review
Switch to `high` for final implementation:

```toml
model_reasoning_effort = "high"
```

### Emergency Fixes
Use `low` for quick patches:

```bash
codex exec -c model_reasoning_effort=low --experimental-json "Fix typo in config"
```

## Model Availability

**Current Status (Oct 2025)**:

| Model | Status | Notes |
|-------|--------|-------|
| `gpt-5-codex` | ✅ Supported | Only available model |
| `gpt-4.1` | ❌ Unsupported | Returns 400 Bad Request |
| `gpt-4.1-mini` | ❌ Unsupported | Returns 400 Bad Request |
| `o1-mini` | ❌ Unsupported | Returns 400 Bad Request |
| `o3` | ❌ Unsupported | Returns 400 Bad Request |

**When faster models become available**, update `packages/ai/src/codex.ts`:

```typescript
export async function codexTextResponse(prompt: string): Promise<string> {
  const args = [
    "exec",
    "--model", process.env.CODEX_MODEL ?? "gpt-4.1",  // ← Change default
    "--experimental-json",
    prompt
  ];
  // ...
}
```

## Monitoring Performance

Track Codex execution time in artifacts:

```bash
# View recent Codex calls
ls -lt .agent-loop/artifacts/issue-*-code.json | head -5

# Check execution time in artifact
cat .agent-loop/artifacts/issue-3000-code.json | grep '"timestamp"'
```

## Troubleshooting

### "Codex CLI timeout after 600000ms"

**Cause**: Task too complex for current reasoning effort + timeout.

**Solutions**:
1. Lower reasoning effort to `medium`
2. Increase timeout to 900s (15 min)
3. Break task into smaller chunks (reduce files per generation)

### "Unsupported model"

**Cause**: Model not yet available in Codex CLI.

**Solution**: Use `gpt-5-codex` (only supported model as of Oct 2025).

### Slow Performance

**Symptoms**: Every Codex call takes 5+ minutes.

**Diagnosis**:
1. Check `~/.codex/config.toml` - is `model_reasoning_effort = "high"`?
2. Check task complexity - are you generating 8+ files?

**Solutions**:
1. Use `medium` for most tasks, reserve `high` for complex algorithms
2. Increase parallelism - generate files in batches
3. Wait for faster models to become available

## Future Optimizations

When additional models are supported:

1. **Use gpt-4.1-mini for simple tasks** (package.json, configs)
2. **Use gpt-4.1 for standard features** (APIs, components)
3. **Use gpt-5-codex for complex algorithms** (generators, solvers)
4. **Use o3 for research-level problems** (novel algorithms)

This would enable **dynamic model selection** based on task complexity.
