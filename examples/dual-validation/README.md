# Dual Vision Validation Demo

**What this shows:** Claude + Codex cross-validating the same KDP page

**Prerequisites:** Issue #7 complete (VisualValidationPlugin with dual vision)

**Status:** 🔄 Ready to build (requires Issue #7)

## What You'll See

- Both Claude and Codex analyze same screenshot
- Agreement/disagreement detection
- Escalation on >50% disagreement
- Margin validation by both models
- Real KDP validation workflow

## Setup Data

Uses existing fixtures:
- `../wordsearch/page.html` - Valid KDP page (40px margins)
- `bad-margins.html` - Invalid page (<36px margins) for testing failures
- `ambiguous.html` - Edge case to trigger disagreement

## Run the Demo

```bash
# After Issue #7 is complete:
./examples/dual-validation/run.sh
```

## Expected Output

```
🧪 Dual Vision Validation Demo
==============================

Test 1: Valid page (both models should agree)
--------------------------------------------------
Claude: ✅ Margins OK (40px ≥ 36px)
Codex:  ✅ Margins OK (40px ≥ 36px)
Agreement: 100%
Result: ✅ PASSED

Test 2: Invalid margins (both should catch error)
--------------------------------------------------
Claude: ❌ Margins too small (20px < 36px)
Codex:  ❌ Margins too small (20px < 36px)
Agreement: 100%
Result: ❌ FAILED - Escalated to GitHub

Test 3: Ambiguous case (trigger disagreement)
--------------------------------------------------
Claude: ✅ Margins acceptable (36px)
Codex:  ❌ Margins borderline (36px, recommend >40px)
Agreement: 50% (DISAGREEMENT!)
Result: ⚠️  ESCALATED - Human review needed

✅ Dual vision validation working!
```

## Manual Testing

```bash
# After Issue #7
cd packages/plugins

# Test with valid page
bun run src/test-visual-validation.ts \
    ../../examples/wordsearch/page.html

# Test with invalid page
bun run src/test-visual-validation.ts \
    ../../examples/dual-validation/bad-margins.html

# Test with Codex disabled
CODEX_CLI_DISABLED=true bun run src/test-visual-validation.ts \
    ../../examples/wordsearch/page.html
```

## Test Fixtures

### `bad-margins.html` (Will create during Issue #6-7)
```html
<!-- Intentionally fails validation -->
<style>
  .puzzle-grid { margin: 20px; } /* <36px = FAIL */
</style>
```

### `ambiguous.html` (Will create during Issue #6-7)
```html
<!-- Edge case: exactly 36px (boundary condition) -->
<style>
  .puzzle-grid { margin: 36px; } /* Exactly at threshold */
</style>
```

## What This Proves

- ✅ Dual vision validation works
- ✅ Both models can detect margin issues
- ✅ Disagreement detection works
- ✅ Escalation triggers properly
- ✅ **Core ADLS validation workflow complete!**

## Integration with ADLS

This example demonstrates the **core validation loop** of ADLS:
1. Render HTML → PNG (Issue #5)
2. Claude analyzes (Issue #4)
3. Codex cross-validates (Issue #7)
4. Compare findings
5. Escalate if needed (Issue #9)

**This is the minimal viable ADLS workflow!**
