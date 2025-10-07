# @adls/ai - AI Model Wrappers

Wrappers for Claude SDK and Codex CLI.

## Authentication Required

**Both AI services use login-based authentication (no API keys needed):**

### Claude SDK
Uses credentials from Claude Code login automatically. The SDK detects stored credentials.

### Codex CLI
```bash
codex login
```

This stores credentials in `~/.codex/config.toml`. Verify with:
```bash
codex --version
cat ~/.codex/config.toml | grep model
```

## Usage

### Claude Vision Analysis

```typescript
import { claudeVisionAnalyzePng } from "@adls/ai/claude";

const pngBase64 = "..."; // Base64 encoded PNG
const prompt = "Analyze this KDP puzzle page for print readiness";

const result = await claudeVisionAnalyzePng(pngBase64, prompt);
console.log(result.content[0].text);
```

### Codex CLI Wrapper

```typescript
import { codexTextResponse, codexVisionAnalyzePng } from "@adls/ai/codex";

// Text response
const text = await codexTextResponse("Generate a TypeScript interface");

// Vision analysis
const vision = await codexVisionAnalyzePng(pngBase64, "Check margins");
```

## Environment Variables

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `CLAUDE_VISION_MODEL` | No | `claude-3-5-sonnet-latest` | Claude model override |
| `CODEX_MODEL` | No | `gpt-5-codex` | Codex CLI model override |

**Note:** No API keys needed - both services use stored login credentials.

## Testing

Test Claude Vision API:
```bash
bun run packages/ai/src/test-vision.ts screenshot.png "What do you see?"
```

Test Codex CLI:
```bash
codex exec -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Return 'Codex working'"
```

## Notes

- **Claude SDK**: Uses stored credentials from Claude Code login
- **Codex CLI**: Requires `codex login` completed and CLI in PATH
- Both services use flat-rate/plan-based pricing (no per-token charges)
- Codex requires `.codex-rollouts/` directory for telemetry
