#!/usr/bin/env bun
import { claudeVisionAnalyzePng } from "./claude";
import { readFileSync } from "fs";

const [pngPath, prompt] = process.argv.slice(2);

if (!pngPath || !prompt) {
  console.error("Usage: bun run test-vision.ts <png-file> <prompt>");
  console.error("Example: bun run test-vision.ts screenshot.png 'Analyze this image'");
  process.exit(1);
}

try {
  // Read PNG file and convert to base64
  const pngBuffer = readFileSync(pngPath);
  const pngBase64 = pngBuffer.toString("base64");

  console.log(`Analyzing ${pngPath}...`);
  console.log(`Prompt: ${prompt}`);
  console.log("");

  // Call Claude Vision API
  const result = await claudeVisionAnalyzePng(pngBase64, prompt);

  if (!result.success) {
    console.error("Vision analysis failed:", result.error);
    process.exit(1);
  }

  console.log("Claude's Analysis:");
  console.log("------------------");
  console.log(result.textContent);
  console.log("");
  console.log("✅ Vision API working!");
} catch (error) {
  console.error("Error:", error instanceof Error ? error.message : String(error));
  process.exit(1);
}
