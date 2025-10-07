import { chromium } from "playwright";
import * as fs from "node:fs/promises";
import * as path from "node:path";

/**
 * Render a local HTML or SVG file to PNG buffer.
 * - `inputPath` can be an HTML with embedded SVG (book page), or raw SVG via data URL.
 */
export async function renderFileToPng(inputPath: string, selector?: string): Promise<Buffer> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 }); // better legibility
    const full = path.resolve(inputPath);
    await page.goto(`file://${full}`, { waitUntil: "networkidle" });

    // Grab console errors for debugging artifacts folder (optional)
    const errors: string[] = [];
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });

    let buf: Buffer;
    if (selector) {
      const el = await page.waitForSelector(selector, { state: "attached", timeout: 5000 });
      buf = await el.screenshot({ type: "png" });
    } else {
      buf = await page.screenshot({ fullPage: true, type: "png" });
    }

    if (errors.length) {
      const logPath = path.join(process.cwd(), ".agent-loop", "artifacts");
      await fs.mkdir(logPath, { recursive: true });
      await fs.writeFile(path.join(logPath, "console-errors.log"), errors.join("\n"), "utf8");
    }
    return buf;
  } finally {
    await browser.close();
  }
}
