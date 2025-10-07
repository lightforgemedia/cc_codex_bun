# HTML Renderer Demo

**What this shows:** Playwright rendering HTML to PNG screenshots

**Prerequisites:** Issue #5 complete (@adls/render package with Playwright)

**Status:** 🔄 Ready to build (requires Issue #5)

## What You'll See

- HTML file → PNG screenshot conversion
- Full page rendering (6x9 inch KDP page size)
- Element-specific rendering with selectors
- CLI tool for standalone testing
- Foundation for visual validation

## Setup Data

- `sample.html` - Styled test page with gradient background
- `element-test.html` - Page with specific elements to capture

## Run the Demo

```bash
# After Issue #5 is complete:
./examples/html-renderer/run.sh
```

## Expected Output

```
🧪 HTML Renderer Demo
=====================

Test 1: Full page render
✅ Rendered: sample-full.png (432x648px)

Test 2: Element render (selector: .card)
✅ Rendered: sample-card.png (specific element only)

Test 3: CLI wrapper test
✅ CLI tool working: bun run render sample.html

Test 4: Stdin HTML
✅ Rendered inline HTML to output.png

📸 All screenshots saved to: examples/html-renderer/output/
```

## Manual Testing

```bash
# After Issue #5
cd packages/render

# Full page render
bun run src/cli.ts ../../examples/html-renderer/sample.html > output.png

# Element render
bun run src/cli.ts ../../examples/html-renderer/sample.html --selector=".card" > card.png

# Stdin HTML
echo '<h1>Test</h1>' | bun run src/cli.ts - > test.png

# View output
open output.png
```

## What This Proves

- ✅ Playwright rendering works
- ✅ Can capture full pages and specific elements
- ✅ CLI tool for easy testing
- ✅ Ready for KDP page rendering (Issue #6)
- ✅ Ready for visual validation (Issue #7)
