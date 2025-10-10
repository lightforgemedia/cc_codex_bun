#!/usr/bin/env bun
/**
 * Build a standalone Agent Loop CLI bundle for local distribution.
 *
 * Produces a self-contained executable plus bootstrap template under dist/agent-loop.
 */

import { mkdirSync, rmSync, existsSync, cpSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "bun";

const ROOT = import.meta.dir;
const PROJECT_ROOT = join(ROOT, "..");
const DIST_DIR = join(PROJECT_ROOT, "dist", "agent-loop");
const CLI_OUTFILE = join(DIST_DIR, process.platform === "win32" ? "agent-loop.exe" : "agent-loop");
const TEMPLATE_DIR = join(PROJECT_ROOT, "templates", "agent-cli");

function ensureCleanDist() {
  if (existsSync(DIST_DIR)) {
    rmSync(DIST_DIR, { recursive: true, force: true });
  }
  mkdirSync(DIST_DIR, { recursive: true });
}

async function buildExecutable() {
  const entry = join(PROJECT_ROOT, "apps", "agent-loop", "src", "main.ts");
  const externals = [
    "electron",
    "chromium-bidi/*",
    "chromium-bidi/lib/cjs/bidiMapper/BidiMapper",
    "chromium-bidi/lib/cjs/cdp/CdpConnection"
  ];
  const args = [
    "build",
    entry,
    "--compile",
    "--outfile",
    CLI_OUTFILE,
    ...externals.flatMap(mod => ["--external", mod])
  ];

  const proc = spawn({
    cmd: ["bun", ...args],
    stdout: "inherit",
    stderr: "inherit"
  });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`bun build failed with exit code ${exitCode}`);
  }
}

function copyTemplate() {
  if (existsSync(TEMPLATE_DIR)) {
    cpSync(TEMPLATE_DIR, join(DIST_DIR, "template"), { recursive: true });
  }
}

function writeReadme() {
  const readme = `# Agent Loop CLI (local bundle)

This directory contains the self-contained Agent Loop executable plus a starter template.

## Contents

- \`agent-loop\` — compiled Bun binary (or \`agent-loop.exe\` on Windows)
- \`template/\` — scaffold with an example \`.agent-loop/\` directory and usage docs

## Local Usage

1. Copy the binary somewhere on your PATH (or reference it directly).
2. Bootstrap a working directory: \`cp -R template my-agent-project && cd my-agent-project\`.
3. Follow the template README for environment setup and invocation details.

> NOTE: The binary still expects Bun, Playwright, and external CLIs (Claude, Codex) to be installed on the host machine.
`;

  writeFileSync(join(DIST_DIR, "README.md"), readme);
}

async function main() {
  console.log("🧱 Building Agent Loop CLI bundle...");
  ensureCleanDist();
  await buildExecutable();
  copyTemplate();
  writeReadme();
  console.log(`✅ Bundle complete: ${DIST_DIR}`);
  console.log("   - Binary:", CLI_OUTFILE);
  console.log("   - Template:", join(DIST_DIR, "template"));
}

await main().catch(error => {
  console.error("❌ Failed to build Agent Loop CLI bundle");
  console.error(error);
  process.exit(1);
});
