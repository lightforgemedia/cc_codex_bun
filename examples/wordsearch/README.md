# KDP Word Search Page Demo

**What this shows:** Real KDP puzzle book page with proper formatting and safe-area margins

**Prerequisites:** Issue #6 complete (test fixture created)

**Status:** ✅ Ready to use (fixture complete)

## What You'll See

- Real 6×9 inch KDP puzzle page
- 12×12 word search grid
- Safe-area margins (40px > 36px requirement)
- Print-ready layout
- Foundation for validation testing

## Setup Data

- `page.html` - Complete KDP word search page
  - Page size: 432×648px (6×9 inches @ 72dpi)
  - Grid margins: 40px (safe area ✓)
  - Word list margins: 40px (safe area ✓)
  - 12×12 letter grid
  - 10 hidden words

## Run the Demo

```bash
# After Issue #5 (renderer) is complete:
./examples/wordsearch/run.sh
```

## Expected Output

```
🧪 KDP Word Search Page Demo
============================

Rendering page.html...
✅ Rendered: output/wordsearch-page.png

Page Specifications:
- Dimensions: 432×648px (6×9 inches)
- Grid margins: 40px (✓ >36px safe area)
- Word list margins: 40px (✓ >36px safe area)
- Grid size: 12×12 letters
- Hidden words: 10

📄 KDP page ready for validation!

View output:
  open examples/wordsearch/output/wordsearch-page.png
```

## Manual Testing

```bash
# After Issue #5
bun run packages/render/src/cli.ts \
    examples/wordsearch/page.html \
    > wordsearch.png

open wordsearch.png
```

## Validation Checklist

This page is designed to **pass** all KDP requirements:
- ✅ Page size: 6×9 inches (432×648px @ 72dpi)
- ✅ Margins ≥36px on all sides (actual: 40px)
- ✅ No content cutoff at edges
- ✅ Text readable (≥10pt font)
- ✅ Grid properly aligned
- ✅ Clean, print-ready layout

## What This Proves

- ✅ Real KDP page structure
- ✅ Proper margin compliance
- ✅ Ready for visual validation (Issue #7)
- ✅ Ready for DOM inspection (Issue #8)
- ✅ Baseline for testing validation plugins
