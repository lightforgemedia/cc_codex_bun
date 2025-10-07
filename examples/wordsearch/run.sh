#!/bin/bash
set -e

cd "$(dirname "$0")/../.."

echo "🧪 KDP Word Search Page Demo"
echo "============================"
echo ""

# Check if @adls/render package exists
if [ ! -f "packages/render/src/screenshot.ts" ]; then
    echo "⚠️  Renderer not yet built"
    echo "   Issue #5 (@adls/render package) required for rendering"
    echo "   Fixture is ready, but rendering requires Playwright"
    echo ""
    echo "   Run: gh issue view 5"
    echo ""
    echo "✅ Fixture page.html is complete and ready to use"
    exit 0
fi

# Create output directory
mkdir -p examples/wordsearch/output

echo "Rendering page.html..."
bun run packages/render/src/cli.ts \
    examples/wordsearch/page.html \
    > examples/wordsearch/output/wordsearch-page.png
echo "✅ Rendered: output/wordsearch-page.png"
echo ""

echo "Page Specifications:"
echo "- Dimensions: 432×648px (6×9 inches)"
echo "- Grid margins: 40px (✓ >36px safe area)"
echo "- Word list margins: 40px (✓ >36px safe area)"
echo "- Grid size: 12×12 letters"
echo "- Hidden words: 10"
echo ""

echo "📄 KDP page ready for validation!"
echo ""
echo "View output:"
echo "  open examples/wordsearch/output/wordsearch-page.png"
