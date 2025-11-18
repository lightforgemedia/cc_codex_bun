#!/usr/bin/env bun
/**
 * ADLS CLI - Autonomous Development Loop System
 *
 * Usage:
 *   bun run cli.ts --server              # Start dashboard server
 *   bun run cli.ts --validate <file> <id> # Run validation (legacy)
 */

import { Orchestrator } from "./orchestrator";
import { IssueQueue } from "../../../packages/core/src/issue-queue";
import { DashboardServer, attachDashboardBroadcasts } from "./api/server";
import { existsSync } from "node:fs";

async function startDashboardMode(port = 3939) {
  console.log("🤖 ADLS Autonomous Development Loop\n");
  console.log("Starting in dashboard mode...\n");

  // Initialize queue and orchestrator
  const queue = new IssueQueue();
  const orchestrator = new Orchestrator(queue);

  // Start dashboard server
  const dashboard = new DashboardServer(orchestrator);
  dashboard.start(port);

  // Attach real-time broadcasts
  attachDashboardBroadcasts(orchestrator, dashboard);

  console.log("✅ Dashboard ready!\n");
  console.log("   📊 Open http://localhost:" + port + " to monitor");
  console.log("   🔄 Processing issues automatically\n");

  // Start orchestrator loop
  orchestrator.start();

  // Graceful shutdown
  process.on("SIGINT", () => {
    console.log("\n\n🛑 Shutting down...");
    orchestrator.stop();
    dashboard.stop();
    process.exit(0);
  });

  // Keep process alive
  await new Promise(() => {});
}

async function startValidationMode(htmlPath: string, issueNumber: number) {
  // Import and run legacy validation mode
  const { runValidation } = await import("./main");
  await runValidation(htmlPath, issueNumber);
}

function printHelp() {
  console.log(`
🤖 ADLS - Autonomous Development Loop System

USAGE:
  bun run cli.ts --server [--port PORT]      Start dashboard server
  bun run cli.ts --validate FILE ID          Run validation (legacy)
  bun run cli.ts --help                      Show this help

DASHBOARD MODE:
  --server              Start HTTP + WebSocket server for monitoring
  --port PORT           Dashboard port (default: 3939)

VALIDATION MODE (Legacy):
  --validate FILE ID    Run validation on HTML file

EXAMPLES:
  bun run cli.ts --server
  bun run cli.ts --server --port 8080
  bun run cli.ts --validate examples/wordsearch/page.html 123

ENVIRONMENT:
  ANTHROPIC_API_KEY     Claude API key (required)
  CODEX_API_KEY         Codex API key (optional)
  GITHUB_TOKEN          GitHub token (for PR creation)
`);
}

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    printHelp();
    process.exit(0);
  }

  if (args.includes("--server")) {
    const portIndex = args.indexOf("--port");
    const port = portIndex >= 0 ? parseInt(args[portIndex + 1], 10) : 3939;

    if (isNaN(port)) {
      console.error("Error: --port must be a valid integer");
      process.exit(1);
    }

    startDashboardMode(port);
    return;
  }

  if (args.includes("--validate")) {
    const validateIndex = args.indexOf("--validate");
    const htmlPath = args[validateIndex + 1];
    const issueNumber = parseInt(args[validateIndex + 2], 10);

    if (!htmlPath || isNaN(issueNumber)) {
      console.error("Error: --validate requires <html-file> <issue-number>");
      console.error("Example: bun run cli.ts --validate examples/wordsearch/page.html 123");
      process.exit(1);
    }

    if (!existsSync(htmlPath)) {
      console.error(`Error: HTML file not found: ${htmlPath}`);
      process.exit(1);
    }

    startValidationMode(htmlPath, issueNumber);
    return;
  }

  // Default: show help
  console.error("Error: Unknown command\n");
  printHelp();
  process.exit(1);
}

main();
