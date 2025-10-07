#!/usr/bin/env bun
/**
 * Test Claude Agent SDK vision analysis with query() function
 */

import { claudeVisionAnalyzePng } from "./claude";
import * as fs from "node:fs/promises";

async function testVisionQuery() {
  console.log("Testing Claude Agent SDK vision analysis...\n");

  try {
    // Use the wordsearch page PNG we already created
    const pngPath = "/Users/tawawhite/TRADING/cc_codex_bun/examples/wordsearch/page.png";

    console.log(`1. Reading PNG from ${pngPath}...`);
    const pngBuffer = await fs.readFile(pngPath);
    const pngBase64 = pngBuffer.toString("base64");
    console.log(`   ✓ Read ${pngBuffer.length} bytes`);

    console.log("\n2. Sending to Claude Agent SDK...");
    const response = await claudeVisionAnalyzePng(
      pngBase64,
      "Describe what you see in this image. Is it a word search puzzle?"
    );

    console.log("   ✓ Received response");

    if (!response.success) {
      console.error("\n❌ Analysis failed!");
      console.error("Error:", response.error);
      console.error("Responses:", JSON.stringify(response.responses, null, 2));
      process.exit(1);
    }

    console.log("\n3. Analysis Result:");
    console.log("Text Content:");
    console.log(response.textContent);
    console.log("\n4. Full Message:");
    console.log(JSON.stringify(response.message, null, 2));

    console.log("\n✅ Test completed successfully!\n");
  } catch (error) {
    console.error("\n❌ Test failed!");
    console.error("Error:", error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack) {
      console.error("\nStack trace:");
      console.error(error.stack);
    }
    process.exit(1);
  }
}

testVisionQuery();
