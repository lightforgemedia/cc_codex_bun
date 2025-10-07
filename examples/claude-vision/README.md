# Claude Vision API Demo

**What this shows:** Claude analyzing images via SDK

**Prerequisites:** Issue #4 complete (@adls/ai package with Claude SDK wrapper)

**Status:** 🔄 Ready to build (requires Issue #4)

## What You'll See

- Claude analyzing a test image
- Vision model identifying content, layout, measurements
- JSON response with findings
- Foundation for visual validation (Issue #7)

## Setup Data

- `test-image.html` - Simple test page to render
- Will use Playwright to render → PNG (Issue #5)
- For now: use any PNG screenshot manually

## Run the Demo

```bash
# After Issue #4 is complete:
./examples/claude-vision/run.sh
```

## Expected Output

```
🧪 Claude Vision API Demo
=========================

Analyzing test image...

Claude's Analysis:
------------------
I can see a test page with:
- Title: "Claude Vision Test" in blue
- Content describing margins and page size
- White background with black bordered box
- Text indicates 50px margins (safe area)
- Page dimensions: 6x9 inches (432x648px)

Findings:
- Margins appear adequate (50px > 36px requirement)
- Text is readable
- Layout is clean and structured

✅ Vision API working!
```

## Manual Testing

```bash
# After Issue #4
cd packages/ai
bun run src/test-vision.ts ../examples/claude-vision/test.png "Analyze this image for print readiness"
```

## What This Proves

- ✅ Claude SDK integration works
- ✅ Vision API can analyze images
- ✅ Can detect layout and measurements
- ✅ Ready for KDP validation (Issue #7)
