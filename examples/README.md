# ADLS Examples

Progressive demos showing features as they're built. Each example runs independently and proves a specific capability.

## Quick Start

```bash
# Run any example
./examples/<example-name>/run.sh
```

## Examples by Issue

### ✅ 1. Codex CLI Basics (Issue #1)
**Status:** Working now
**Shows:** Codex CLI responding to prompts, JSON output, code generation

```bash
./examples/codex-basics/run.sh
```

### 🔄 2. Claude Vision API (Issue #4)
**Status:** Ready to build
**Shows:** Claude analyzing images, vision model integration

```bash
./examples/claude-vision/run.sh
```

**Prerequisites:** Issue #4 (@adls/ai package)

### 🔄 3. HTML Renderer (Issue #5)
**Status:** Ready to build
**Shows:** Playwright rendering HTML → PNG screenshots

```bash
./examples/html-renderer/run.sh
```

**Prerequisites:** Issue #5 (@adls/render package)

### ✅ 4. KDP Word Search Page (Issue #6)
**Status:** Fixture complete
**Shows:** Real 6×9" puzzle page with proper margins

```bash
./examples/wordsearch/run.sh
```

**Prerequisites:** Issue #5 (for rendering)

### 🔄 5. Dual Vision Validation (Issue #7)
**Status:** Ready to build
**Shows:** Claude + Codex cross-validation, disagreement detection

```bash
./examples/dual-validation/run.sh
```

**Prerequisites:** Issue #7 (VisualValidationPlugin)

## Demo Timeline

As you complete issues, more examples become runnable:

| Time | Issue | Example | What You Can Show |
|------|-------|---------|-------------------|
| **Now** | #1 | codex-basics | Codex CLI working |
| 1.5h | #4 | claude-vision | Claude analyzing images |
| 2h | #5 | html-renderer | HTML → PNG rendering |
| 2.25h | #6 | wordsearch | Real KDP page rendered |
| **3h** | #7 | dual-validation | **Full validation working!** |

## Running All Examples

```bash
# Run all working examples
for example in examples/*/run.sh; do
    echo "Running: $example"
    $example || echo "Skipped (prerequisites not met)"
    echo ""
done
```

## What Each Example Proves

- **codex-basics**: Foundation for cross-agent validation
- **claude-vision**: Vision API integration works
- **html-renderer**: Can render pages for validation
- **wordsearch**: Real KDP pages work
- **dual-validation**: **Complete ADLS validation workflow!**

## File Structure

```
examples/
├── README.md                    # This file
├── codex-basics/
│   ├── README.md               # What it shows
│   └── run.sh                  # Demo script
├── claude-vision/
│   ├── README.md
│   ├── test-image.html         # Test fixture
│   └── run.sh
├── html-renderer/
│   ├── README.md
│   ├── sample.html             # Test fixture
│   └── run.sh
├── wordsearch/
│   ├── README.md
│   ├── page.html               # KDP page fixture ✅
│   └── run.sh
└── dual-validation/
    ├── README.md
    └── run.sh
```

## Next Steps

1. Complete Issue #2-3 (workspace setup, types)
2. Build Issue #4 (AI wrappers) → Run claude-vision demo
3. Build Issue #5 (renderer) → Run html-renderer demo
4. Build Issue #7 (validation) → Run dual-validation demo
5. **Show off working ADLS validation!**
