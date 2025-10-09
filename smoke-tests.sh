#!/bin/bash
# Smoke tests for ADLS Phase 1 components
# Run these to verify core functionality after changes

set -e

echo "🧪 Running ADLS Smoke Tests"
echo ""

# Check for Bun
if ! command -v bun &> /dev/null; then
    echo "❌ Bun not found in PATH"
    echo "   Add to PATH: export PATH=\"\$HOME/.bun/bin:\$PATH\""
    exit 1
fi

# Check for Playwright Chromium installation
CHROMIUM_PATH="$HOME/Library/Caches/ms-playwright/chromium-1194/chrome-mac/Chromium.app/Contents/MacOS/Chromium"
if [ ! -f "$CHROMIUM_PATH" ]; then
    echo "⚠️  Playwright Chromium not found"
    echo "   Run: ./scripts/setup-playwright.sh"
    echo ""
    read -p "Install now? (y/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        ./scripts/setup-playwright.sh
    else
        echo "❌ Skipping smoke tests - Playwright not installed"
        exit 1
    fi
fi

echo "✓ Playwright Chromium found"
echo ""

# Test 1: Renderer CLI
echo "1️⃣  Testing renderer CLI..."
if [ ! -f examples/wordsearch/page.html ]; then
  echo "   ❌ Test fixture missing: examples/wordsearch/page.html"
  exit 1
fi

OUTPUT=$(bun packages/render/src/cli.ts examples/wordsearch/page.html)
if [ ! -f examples/wordsearch/page.png ]; then
  echo "   ❌ Renderer failed to create PNG"
  exit 1
fi

SIZE=$(wc -c < examples/wordsearch/page.png)
if [ $SIZE -lt 10000 ]; then
  echo "   ❌ PNG file too small ($SIZE bytes)"
  exit 1
fi

echo "   ✅ Renderer created PNG ($SIZE bytes)"

# Test 2: Claude vision wrapper
echo ""
echo "2️⃣  Testing Claude vision wrapper..."
if [ ! -f packages/ai/src/test-vision-query.ts ]; then
  echo "   ⚠️  Test script missing, creating..."
  cat > packages/ai/src/test-vision-query.ts << 'TESTEOF'
import { claudeVisionAnalyzePng } from "./claude";
import { readFileSync } from "fs";

const png = readFileSync("examples/wordsearch/page.png");
const b64 = png.toString("base64");

const result = await claudeVisionAnalyzePng(b64, "Describe this image in one sentence.");

if (!result.success) {
  console.error("❌ Analysis failed:", result.error);
  process.exit(1);
}

console.log("✅ Claude vision analysis succeeded");
console.log("Response length:", result.textContent.length);
TESTEOF
fi

cd packages/ai && bun src/test-vision-query.ts
echo "   ✅ Claude vision wrapper works"
cd ../..

# Test 3: Visual validation plugin
echo ""
echo "3️⃣  Testing VisualValidationPlugin..."
if [ ! -f test-visual-validation.ts ]; then
  echo "   ❌ Test script missing: test-visual-validation.ts"
  exit 1
fi

export CODEX_CLI_DISABLED=true
RESULT=$(bun test-visual-validation.ts 2>&1)
if echo "$RESULT" | grep -q "✅ Test completed successfully"; then
  echo "   ✅ VisualValidationPlugin works"
else
  echo "   ❌ VisualValidationPlugin failed"
  echo "$RESULT"
  exit 1
fi

# Test 4: DevTools inspector plugin
echo ""
echo "4️⃣  Testing DevToolsInspectorPlugin..."
if [ ! -f test-devtools-inspector.ts ]; then
  echo "   ❌ Test script missing: test-devtools-inspector.ts"
  exit 1
fi

RESULT=$(bun test-devtools-inspector.ts 2>&1)
if echo "$RESULT" | grep -q "✅ Test completed successfully"; then
  echo "   ✅ DevToolsInspectorPlugin works"
else
  echo "   ❌ DevToolsInspectorPlugin failed"
  echo "$RESULT"
  exit 1
fi

# Test 5: Escalation gate plugin (disabled mode)
echo ""
echo "5️⃣  Testing EscalationGatePlugin..."
if [ ! -f test-escalation.ts ]; then
  echo "   ❌ Test script missing: test-escalation.ts"
  exit 1
fi

export GITHUB_ESCALATION_DISABLED=true
RESULT=$(bun test-escalation.ts 999 2>&1)
if echo "$RESULT" | grep -q "✅ Test completed successfully"; then
  echo "   ✅ EscalationGatePlugin works (disabled mode)"
else
  echo "   ❌ EscalationGatePlugin failed"
  echo "$RESULT"
  exit 1
fi

# Test 6: Type checking
echo ""
echo "6️⃣  Testing TypeScript compilation..."
(cd packages/core && npx tsc --noEmit) || exit 1
(cd packages/ai && npx tsc --noEmit) || exit 1
(cd packages/render && npx tsc --noEmit) || exit 1
(cd packages/plugins && npx tsc --noEmit) || exit 1
echo "   ✅ All packages type-check successfully"

# Summary
echo ""
echo "✅ All smoke tests passed!"
echo ""
echo "Components verified:"
echo "  - Renderer (HTML → PNG)"
echo "  - Claude vision wrapper"
echo "  - Visual validation plugin"
echo "  - DevTools inspector plugin"
echo "  - Escalation gate plugin"
echo "  - TypeScript compilation"
