#!/usr/bin/env bun
import { renderFileToPng } from "./screenshot.ts";
import * as fs from "node:fs/promises";
import * as path from "node:path";

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.error("Usage: bun run cli.ts <html-file> [selector]");
    process.exit(1);
  }

  const inputPath = args[0];
  const selector = args[1];

  try {
    console.log(`Rendering ${inputPath}${selector ? ` (selector: ${selector})` : ""}...`);

    const buf = await renderFileToPng(inputPath, selector);

    const outputPath = inputPath.replace(/\.(html|svg)$/, ".png");
    await fs.writeFile(outputPath, buf);

    const stats = await fs.stat(outputPath);
    console.log(`✓ Saved to ${outputPath} (${(stats.size / 1024).toFixed(1)} KB)`);
  } catch (error) {
    console.error("✗ Render failed:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main();
