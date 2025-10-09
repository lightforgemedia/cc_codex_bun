# Claude Vision - KDP Print Validation

Verify this KDP puzzle page for print-readiness:

## Validation Criteria

- **No clipped or overlapping text/graphics** - All content must be fully visible
- **Grid lines are crisp and evenly spaced** - Lines should be consistent thickness and spacing
- **All target words/numbers are readable** - Text must be sharp and legible at print resolution
- **Safe-area respected** - ≥0.375in / ≥36px margins on 6×9in page at 72dpi

## Expected Page Specifications

- **Page size:** 6×9 inches at 72dpi (432×648 pixels)
- **Minimum safe margin:** 0.375 inches (36 pixels)
- **Recommended margin:** 0.5 inches (40 pixels)

## Response Format

Return **JSON only** in this exact format:

```json
{
  "ok": boolean,
  "issues": [
    {
      "severity": "error" | "warning" | "info",
      "message": "description of issue"
    }
  ]
}
```

## Severity Guidelines

- **error** - Blocks print-readiness (e.g., content clipped, margins <36px)
- **warning** - May cause issues (e.g., margins 36-40px, slightly uneven spacing)
- **info** - Observations or suggestions (e.g., optimization opportunities)
