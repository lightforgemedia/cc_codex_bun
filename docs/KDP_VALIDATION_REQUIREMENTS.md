# KDP Puzzle Page Validation Requirements

**Document Version:** 1.0
**Target Format:** 6×9 inch paperback at 72dpi (432×648 pixels)

## Critical Requirements

### 1. Safe Margins

**Minimum safe area:** ≥0.375 inches (≥27 pixels at 72dpi, recommend ≥36px)

All content (text, graphics, puzzles) must stay within the safe area to avoid trimming during printing.

**Common violations:**
- Puzzle grids too close to page edges
- Title text in bleed zone
- Page numbers or footers below margin threshold
- Word lists extending beyond safe area

### 2. Text Clarity

**Requirements:**
- All text readable at print resolution
- No pixelation or aliasing
- Font size appropriate for target audience
- No overlapping characters
- Clear contrast (black text on white for puzzles)

**Common violations:**
- Blurry or low-resolution text
- Font too small (<8pt for body text)
- Anti-aliasing artifacts
- Text rendering issues

### 3. Grid Quality

**For puzzle grids (word search, sudoku, crossword, etc.):**
- Lines crisp and evenly spaced
- Consistent line weight
- No gaps or breaks in grid
- Cells uniform in size
- Adequate spacing between cells

**Common violations:**
- Inconsistent cell spacing
- Thin or faint lines that won't print well
- Grid misalignment
- Jagged or aliased lines

### 4. Content Cutoff

**Requirements:**
- No content extending beyond page bounds
- All elements fully visible
- No `overflow: hidden` hiding content
- Footer/header text within safe area

**Common violations:**
- Absolute positioned elements beyond page
- CSS overflow hiding content
- Images extending past boundaries
- Multi-column layouts with cutoff text

## Validation Checklist

When reviewing a KDP puzzle page, check:

- [ ] All content ≥36px from page edges
- [ ] Page dimensions exactly 432×648px (6×9" @ 72dpi)
- [ ] Text is sharp and readable
- [ ] Grid lines crisp and evenly spaced
- [ ] No content cutoff or overflow
- [ ] Black & white (no unexpected colors)
- [ ] All puzzle elements visible and complete

## Severity Levels

**ERROR** - Must fix before publishing
- Margins below 0.375" threshold
- Content cutoff or clipped
- Unreadable text
- Broken grid structure

**WARNING** - Should review
- Margins close to threshold (36-40px)
- Slightly inconsistent spacing
- Minor aliasing on lines
- Font size on smaller end

**INFO** - Nice to improve
- Could increase margins for safety
- Line weight could be bolder
- Consider larger font sizes
- Layout improvements

## Page Specifications

| Property | Value |
|----------|-------|
| Page size | 6 × 9 inches |
| Resolution | 72 DPI |
| Pixel dimensions | 432 × 648 px |
| Safe margin | ≥0.375 in (≥27 px) |
| Recommended margin | ≥0.5 in (≥36 px) |
| Color mode | Grayscale or B&W |
| Format | PNG or PDF |

## Example Issues

### Good Example
```
✓ Puzzle grid with 45px margins
✓ Title at 20px, body text at 12px
✓ Crisp 1px grid lines
✓ All content within 432×648px bounds
```

### Bad Example
```
✗ Puzzle grid with 15px margins (too small)
✗ Title extends to 10px from top edge
✗ Grid lines inconsistent (1-3px variation)
✗ Footer positioned at bottom: -20px (cutoff)
```

## References

- **KDP Print Specifications:** https://kdp.amazon.com/en_US/help/topic/G201834180
- **Safe Area Guidelines:** Interior content must be ≥0.375" from trim edges
- **Resolution:** 300 DPI for images, 72 DPI minimum for layout preview
