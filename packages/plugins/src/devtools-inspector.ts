import type { ToolPlugin, ToolContext, ToolResult, Finding } from "@adls/core/types";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { writeValidationReport, toolResultToReportData } from "./report-writer";

/**
 * Safe area threshold for KDP print (0.375" at 72dpi = 27px, rounded up to 36px for safety)
 */
const MIN_MARGIN_PX = 36;
const WARN_MARGIN_PX = 40;

/**
 * Expected page dimensions for 6x9" at 72dpi
 */
const EXPECTED_WIDTH = 432;
const EXPECTED_HEIGHT = 648;

/**
 * Element selector configuration for puzzle-specific validation
 */
export interface ElementSelectorConfig {
  /** Primary content element to validate (e.g., ".puzzle-grid", ".sudoku-grid") */
  requiredElement?: string;
  /** Optional secondary element (e.g., ".word-list", ".instructions") */
  optionalElement?: string;
}

/**
 * DevTools Inspector Plugin Configuration
 */
export interface DevToolsInspectorConfig {
  /** Puzzle-specific element selectors */
  selectors?: ElementSelectorConfig;
  /** Custom page dimensions (defaults to 432×648px) */
  pageDimensions?: { width: number; height: number };
  /** Custom margin thresholds (defaults to 36px min, 40px warn) */
  margins?: { min: number; warn: number };
}

/**
 * DevTools Inspector Plugin
 *
 * Uses Playwright to measure element bounding boxes and validate layout requirements
 * for KDP puzzle page print-readiness.
 *
 * Configurable per puzzle type via selectors option.
 */
export class DevToolsInspectorPlugin implements ToolPlugin {
  name = "devtools-inspector";
  type: "validator" = "validator";

  private config: DevToolsInspectorConfig;

  constructor(config: DevToolsInspectorConfig = {}) {
    this.config = config;
  }

  estimateDuration(): number {
    return 5000; // 5 seconds (browser launch + measurement)
  }

  isApplicable(ctx: ToolContext): boolean {
    return ctx.stage === "verify" || ctx.stage === "review";
  }

  async execute(ctx: ToolContext): Promise<ToolResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];

    // Get HTML content from context
    const pageFile = ctx.config?.pageFile as string | undefined;
    const htmlContent = ctx.config?.htmlContent as string | undefined;

    let html: string;
    if (htmlContent) {
      html = htmlContent;
    } else if (pageFile) {
      html = readFileSync(pageFile, "utf-8");
    } else {
      findings.push({
        severity: "error",
        message: "No HTML content or page file provided in context"
      });
      return {
        success: false,
        validation: {
          validator: "devtools-dom",
          passed: false,
          findings,
          suggestions: ["Provide pageFile or htmlContent in context.config"]
        },
        metrics: { duration: Date.now() - startTime }
      };
    }

    // Launch browser and measure elements
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage();

      // Set viewport to match expected page size
      await page.setViewportSize({ width: EXPECTED_WIDTH, height: EXPECTED_HEIGHT });

      // Load HTML content
      await page.setContent(html, { waitUntil: "networkidle" });

      // Measure page dimensions
      const pageDimensions = await page.evaluate(() => {
        return {
          width: document.body.scrollWidth,
          height: document.body.scrollHeight,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight
        };
      });

      // Check page dimensions
      if (pageDimensions.width !== EXPECTED_WIDTH || pageDimensions.height !== EXPECTED_HEIGHT) {
        findings.push({
          severity: "warning",
          message: `Page dimensions ${pageDimensions.width}×${pageDimensions.height}px, expected ${EXPECTED_WIDTH}×${EXPECTED_HEIGHT}px`
        });
      } else {
        findings.push({
          severity: "info",
          message: `Page dimensions correct: ${EXPECTED_WIDTH}×${EXPECTED_HEIGHT}px`
        });
      }

      // Get selectors from config
      const requiredSelector = this.config.selectors?.requiredElement;
      const optionalSelector = this.config.selectors?.optionalElement;

      // Only validate specific elements if selectors are configured
      if (requiredSelector || optionalSelector) {
        // Measure required element margins (if configured)
        if (requiredSelector) {
          const requiredMargins = await page.evaluate((selector) => {
            const element = document.querySelector(selector);
            if (!element) return null;

            const rect = element.getBoundingClientRect();
            return {
              top: rect.top,
              left: rect.left,
              right: window.innerWidth - rect.right,
              bottom: window.innerHeight - rect.bottom,
              width: rect.width,
              height: rect.height
            };
          }, requiredSelector);

          if (requiredMargins) {
            this.validateMargins(requiredSelector, requiredMargins, findings);
          } else {
            findings.push({
              severity: "warning",
              message: `Element ${requiredSelector} not found in document`
            });
          }
        }

        // Measure optional element margins (if configured)
        if (optionalSelector) {
          const optionalMargins = await page.evaluate((selector) => {
            const element = document.querySelector(selector);
            if (!element) return null;

            const rect = element.getBoundingClientRect();
            return {
              top: rect.top,
              left: rect.left,
              right: window.innerWidth - rect.right,
              bottom: window.innerHeight - rect.bottom,
              width: rect.width,
              height: rect.height
            };
          }, optionalSelector);

          if (optionalMargins) {
            this.validateMargins(optionalSelector, optionalMargins, findings);
          } else {
            findings.push({
              severity: "info",
              message: `Element ${optionalSelector} not found (optional)`
            });
          }
        }
      } else {
        // No selectors configured - just check that SOME puzzle content exists
        const hasAnyContent = await page.evaluate(() => {
          return !!(
            document.querySelector(".puzzle-grid") ||
            document.querySelector(".sudoku-grid") ||
            document.querySelector(".crossword-grid") ||
            document.querySelector(".content")
          );
        });

        if (!hasAnyContent) {
          findings.push({
            severity: "warning",
            message: "No puzzle content element found. Configure selectors for puzzle-specific validation."
          });
        } else {
          findings.push({
            severity: "info",
            message: "Puzzle content detected. Configure DevToolsInspectorPlugin with specific selectors for detailed margin validation."
          });
        }
      }

      // Check for any content elements exceeding page bounds (excluding html/body)
      const overflowElements = await page.evaluate(({ expectedWidth, expectedHeight }) => {
        const allElements = Array.from(document.querySelectorAll("*"));
        const overflow: string[] = [];

        for (const el of allElements) {
          // Skip html and body elements as they typically match viewport
          const tagName = el.tagName.toLowerCase();
          if (tagName === "html" || tagName === "body") continue;

          const rect = el.getBoundingClientRect();
          if (rect.right > expectedWidth || rect.bottom > expectedHeight) {
            const selector = el.className ? `.${el.className.split(" ")[0]}` : tagName;
            overflow.push(`${selector} extends beyond page bounds (${Math.round(rect.right)}×${Math.round(rect.bottom)}px)`);
          }
        }

        return overflow.slice(0, 5); // Limit to first 5 overflow elements
      }, { expectedWidth: EXPECTED_WIDTH, expectedHeight: EXPECTED_HEIGHT });

      if (overflowElements.length > 0) {
        for (const msg of overflowElements) {
          findings.push({
            severity: "error",
            message: msg
          });
        }
      }

    } catch (error) {
      findings.push({
        severity: "error",
        message: `Browser automation failed: ${error instanceof Error ? error.message : String(error)}`
      });
    } finally {
      // Ensure browser is closed
      if (browser) {
        await browser.close();
      }
    }

    // Determine overall pass/fail
    const hasErrors = findings.some(f => f.severity === "error");
    const passed = !hasErrors;

    const duration = Date.now() - startTime;

    const result: ToolResult = {
      success: passed,
      validation: {
        validator: "devtools-dom",
        passed,
        findings,
        suggestions: hasErrors
          ? ["Adjust margins to ≥36px on all sides", "Ensure all content fits within 432×648px page bounds"]
          : []
      },
      metrics: { duration }
    };

    // Write validation report to markdown
    const issueId = ctx.issueId || "unknown";
    const reportData = toolResultToReportData(
      issueId,
      ctx.stage,
      "devtools-inspector",
      "validator",
      result,
      pageFile,
      ["Playwright DevTools"]
    );

    const reportPath = writeValidationReport(reportData);
    console.log(`   📝 Report: ${reportPath}`);

    return result;
  }

  /**
   * Validate margins for an element against KDP safe-area requirements
   */
  private validateMargins(
    elementName: string,
    margins: { top: number; left: number; right: number; bottom: number },
    findings: Finding[]
  ): void {
    const { top, left, right, bottom } = margins;
    const minMargin = Math.min(top, left, right, bottom);

    if (minMargin < MIN_MARGIN_PX) {
      findings.push({
        severity: "error",
        message: `${elementName} margins too small: min ${Math.round(minMargin)}px < ${MIN_MARGIN_PX}px required (top:${Math.round(top)} left:${Math.round(left)} right:${Math.round(right)} bottom:${Math.round(bottom)})`
      });
    } else if (minMargin < WARN_MARGIN_PX) {
      findings.push({
        severity: "warning",
        message: `${elementName} margins close to minimum: min ${Math.round(minMargin)}px (recommended ≥${WARN_MARGIN_PX}px)`
      });
    } else {
      findings.push({
        severity: "info",
        message: `${elementName} margins OK: min ${Math.round(minMargin)}px (top:${Math.round(top)} left:${Math.round(left)} right:${Math.round(right)} bottom:${Math.round(bottom)})`
      });
    }
  }
}
