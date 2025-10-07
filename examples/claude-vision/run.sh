#!/bin/bash
set -e

cd "$(dirname "$0")/../.."

echo "🧪 Claude Vision API Demo"
echo "========================="
echo ""

# Check if @adls/ai package exists
if [ ! -f "packages/ai/src/claude.ts" ]; then
    echo "❌ Prerequisites not met!"
    echo "   Please complete Issue #4 (@adls/ai package) first"
    echo ""
    echo "   Run: gh issue view 4"
    exit 1
fi

# TODO: After Issue #5 (Playwright renderer), convert HTML to PNG
# For now, require manual PNG
if [ ! -f "examples/claude-vision/test.png" ]; then
    echo "⚠️  No test.png found"
    echo "   After Issue #5, this will auto-generate from test-image.html"
    echo "   For now, create a screenshot manually and save as test.png"
    exit 1
fi

echo "Analyzing test image..."
echo ""

# Run Claude vision analysis
bun run packages/ai/src/test-vision.ts \
    examples/claude-vision/test.png \
    "Analyze this image for print readiness. Check margins, text readability, and layout."

echo ""
echo "✅ Vision API working!"
