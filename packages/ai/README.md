# @adls/ai - AI Model Wrappers

Wrappers for Claude Agent SDK and Codex CLI.

## Authentication Required

### Claude Agent SDK

**Uses Claude Code session credentials automatically** - no API key needed!

The SDK uses the token stored in `~/.claude.json` (created when you log into Claude Code).

**One-time setup:**
```bash
claude setup-token  # Only needed if token not already set up
```

**⚠️ Current Issue (Oct 8, 2025):**
Claude CLI requires interactive terms acceptance for updated privacy policy. Until terms are accepted, the Agent SDK fails with "process exited with code 1".

**What we've done:**
- ✅ Added `permissionMode: 'bypassPermissions'` for automation mode
- ⚠️ This enables non-interactive permissions BUT doesn't bypass terms acceptance

**Workaround:**
Run `claude` interactively in a non-sandboxed terminal to accept terms. The SDK will work after that.

### Codex CLI

**Requires login:**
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

**Note:**
- Claude Agent SDK uses stored token from `~/.claude.json` (no API key needed)
- Codex CLI uses stored credentials from `codex login`
- Both use subscription-based pricing (no per-token charges)

## Testing

Test Claude Vision API:
```bash
bun run packages/ai/src/test-vision.ts screenshot.png "What do you see?"
```

Test Codex CLI (text only):
```bash
codex exec -c telemetry.rollout_recorder.path="$(pwd)/.codex-rollouts" \
  --skip-git-repo-check \
  "Return 'Codex working'"
```

Test Visual Validation (Claude only):
```bash
CODEX_CLI_DISABLED=true bun test-visual-validation.ts
```

## Notes

- **Claude Agent SDK**: Uses Max plan credentials from `~/.claude.json`
  - No API key required
  - Usage counts against Max plan subscription
  - Requires Claude Code CLI installed and authenticated
- **Codex CLI**: Requires `codex login` completed and CLI in PATH
  - Uses flat-rate pricing (no per-token charges)
  - Requires `.codex-rollouts/` directory for telemetry
- **Terms acceptance**: Claude CLI may require interactive terms acceptance (see Known Limitations)

### Known Limitations

**Terms Acceptance Required (Current)**: As of October 8, 2025, Claude Code requires interactive acceptance of updated privacy policy terms. The CLI blocks with:

```
[ACTION REQUIRED] An update to our Consumer Terms and Privacy Policy has taken effect on October 8, 2025.
You must run `claude` to review the updated terms.
```

This causes the Agent SDK to fail with "process exited with code 1" because it cannot accept terms non-interactively.

**Workaround:**
- Run `claude` interactively in a terminal outside of Claude Code's sandboxed shell
- Accept the updated terms
- Agent SDK will work normally after terms are accepted

**Codex Vision Timeout Issue**: `codex exec --image` currently experiences timeout issues with `gpt-5-codex` when processing complex images (e.g., full-page KDP puzzle screenshots). Text-only Codex commands work reliably. Use `CODEX_CLI_DISABLED=true` to run vision validation with Claude only.
