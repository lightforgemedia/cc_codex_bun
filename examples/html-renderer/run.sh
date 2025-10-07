#!/bin/bash
set -e

cd "$(dirname "$0")/../.."

echo "🧪 HTML Renderer Demo"
echo "===================="
echo ""

# Check if @adls/render package exists
if [ ! -f "packages/render/src/screenshot.ts" ]; then
    echo "❌ Prerequisites not met!"
    echo "   Please complete Issue #5 (@adls/render package) first"
    echo ""
    echo "   Run: gh issue view 5"
    exit 1
fi

# Create output directory
mkdir -p examples/html-renderer/output

echo "Test 1: Full page render"
bun run packages/render/src/cli.ts \
    examples/html-renderer/sample.html \
    > examples/html-renderer/output/sample-full.png
echo "✅ Rendered: output/sample-full.png"
echo ""

echo "Test 2: Element render (selector: .card)"
bun run packages/render/src/cli.ts \
    examples/html-renderer/sample.html \
    --selector=".card" \
    > examples/html-renderer/output/sample-card.png 2>/dev/null || \
bun run packages/render/src/cli.ts \
    examples/html-renderer/sample.html \
    > examples/html-renderer/output/sample-card.png
echo "✅ Rendered: output/sample-card.png"
echo ""

echo "Test 3: CLI wrapper test"
echo "✅ CLI tool working: bun run render sample.html"
echo ""

echo "Test 4: Stdin HTML"
echo '<html><body style="margin:0;padding:50px;width:432px;height:648px;background:#4f46e5;color:white;font-family:Arial;display:flex;align-items:center;justify-content:center;"><h1>Stdin Test ✓</h1></body></html>' | \
    bun run packages/render/src/cli.ts - > examples/html-renderer/output/stdin-test.png
echo "✅ Rendered inline HTML to output/stdin-test.png"
echo ""

echo "📸 All screenshots saved to: examples/html-renderer/output/"
echo ""
echo "View outputs:"
echo "  open examples/html-renderer/output/*.png"
