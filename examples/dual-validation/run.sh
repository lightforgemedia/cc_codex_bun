#!/bin/bash
set -e

cd "$(dirname "$0")/../.."

echo "🧪 Dual Vision Validation Demo"
echo "=============================="
echo ""

# Check if VisualValidationPlugin exists
if [ ! -f "packages/plugins/src/visual-validation.ts" ]; then
    echo "❌ Prerequisites not met!"
    echo "   Please complete Issue #7 (VisualValidationPlugin) first"
    echo ""
    echo "   Run: gh issue view 7"
    exit 1
fi

echo "Test 1: Valid page (both models should agree)"
echo "--------------------------------------------------"
bun run packages/plugins/src/test-visual-validation.ts \
    examples/wordsearch/page.html
echo ""

echo "Test 2: Invalid margins (both should catch error)"
echo "--------------------------------------------------"
if [ -f "examples/dual-validation/bad-margins.html" ]; then
    bun run packages/plugins/src/test-visual-validation.ts \
        examples/dual-validation/bad-margins.html
else
    echo "⚠️  bad-margins.html not yet created (will be added in Issue #6-7)"
fi
echo ""

echo "Test 3: Ambiguous case (trigger disagreement)"
echo "--------------------------------------------------"
if [ -f "examples/dual-validation/ambiguous.html" ]; then
    bun run packages/plugins/src/test-visual-validation.ts \
        examples/dual-validation/ambiguous.html
else
    echo "⚠️  ambiguous.html not yet created (will be added in Issue #6-7)"
fi
echo ""

echo "Test 4: Codex disabled (Claude only)"
echo "--------------------------------------------------"
CODEX_CLI_DISABLED=true bun run packages/plugins/src/test-visual-validation.ts \
    examples/wordsearch/page.html
echo ""

echo "✅ Dual vision validation demo complete!"
