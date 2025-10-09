#!/usr/bin/env bun

// Direct test of codex with a known-good prompt to isolate the issue

import { spawn } from "node:child_process";

const simplePrompt = `Generate a TypeScript interface for RetryOptions with these fields:
- maxAttempts: number (default 3)
- initialDelay: number (default 1000)
- maxDelay: number (default 10000)

Output ONLY JSON: {"files": [{"path": "test.ts", "content": "..."}], "summary": "..."}`;

console.log("Testing Codex with simple multi-file prompt...");
console.log(`Prompt length: ${simplePrompt.length} chars\n`);

const child = spawn("codex", [
  "exec",
  "--model", "gpt-5-codex",
  "--experimental-json",
  "--skip-git-repo-check"
], { stdio: ["pipe", "pipe", "pipe"] });

child.stdin.write(simplePrompt);
child.stdin.end();

let out = "";
let err = "";

child.stdout.on("data", chunk => {
  const data = chunk.toString();
  out += data;
  // Show progress in real-time
  console.log("STDOUT:", data.trim());
});

child.stderr.on("data", chunk => {
  err += chunk.toString();
  console.log("STDERR:", chunk.toString().trim());
});

child.on("close", code => {
  console.log(`\nProcess exited with code: ${code}`);
  console.log(`Total output length: ${out.length} chars`);

  if (code === 0 && out.length > 100) {
    console.log("\n✅ Codex responded successfully!");
  } else {
    console.log("\n❌ Codex failed or timed out");
  }
});

// Timeout after 60 seconds
setTimeout(() => {
  console.log("\n⏰ 60 second timeout - killing process");
  child.kill();
}, 60000);
