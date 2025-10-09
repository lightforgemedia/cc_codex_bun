#!/usr/bin/env bun

/**
 * ADLS Setup Verification Script
 *
 * Checks that all required tools and configurations are in place
 * before running ADLS validation workflows.
 */

import { existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { join } from "node:path";

interface CheckResult {
  name: string;
  status: "pass" | "fail" | "warn";
  message: string;
  fix?: string;
}

const results: CheckResult[] = [];

// Helper to run commands safely
function runCommand(command: string): { stdout: string; success: boolean } {
  try {
    const stdout = execSync(command, { encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] });
    return { stdout: stdout.trim(), success: true };
  } catch (error) {
    return { stdout: "", success: false };
  }
}

// Check 1: Bun is installed
function checkBun() {
  const { stdout, success } = runCommand("bun --version");
  if (success && stdout) {
    results.push({
      name: "Bun Runtime",
      status: "pass",
      message: `Installed (v${stdout})`
    });
  } else {
    results.push({
      name: "Bun Runtime",
      status: "fail",
      message: "Not found",
      fix: "Install Bun: curl -fsSL https://bun.sh/install | bash"
    });
  }
}

// Check 2: Claude CLI is installed
function checkClaudeCLI() {
  const { stdout, success } = runCommand("claude --version");
  if (success) {
    results.push({
      name: "Claude CLI",
      status: "pass",
      message: `Installed (${stdout})`
    });
  } else {
    results.push({
      name: "Claude CLI",
      status: "fail",
      message: "Not found",
      fix: "Install Claude Code from https://claude.com/code"
    });
  }
}

// Check 3: Claude authentication
function checkClaudeAuth() {
  const claudeConfigPath = join(process.env.HOME || "", ".claude.json");
  if (existsSync(claudeConfigPath)) {
    results.push({
      name: "Claude Authentication",
      status: "pass",
      message: "~/.claude.json found"
    });
  } else {
    results.push({
      name: "Claude Authentication",
      status: "warn",
      message: "~/.claude.json not found",
      fix: "Run `claude setup-token` to authenticate"
    });
  }
}

// Check 4: Claude terms acceptance
function checkClaudeTerms() {
  const { stdout, success } = runCommand("echo 'test' | claude -p 2>&1");

  if (success && !stdout.includes("ACTION REQUIRED") && !stdout.includes("Terms")) {
    results.push({
      name: "Claude Terms Acceptance",
      status: "pass",
      message: "Terms accepted"
    });
  } else if (stdout.includes("ACTION REQUIRED") || stdout.includes("Terms")) {
    results.push({
      name: "Claude Terms Acceptance",
      status: "fail",
      message: "Terms acceptance required",
      fix: "Run `claude` interactively to accept updated privacy policy"
    });
  } else {
    results.push({
      name: "Claude Terms Acceptance",
      status: "warn",
      message: "Unable to verify (check manually with `claude -p 'test'`)"
    });
  }
}

// Check 5: Playwright is installed
function checkPlaywright() {
  const { success } = runCommand("npx playwright --version");
  if (success) {
    results.push({
      name: "Playwright",
      status: "pass",
      message: "Installed"
    });
  } else {
    results.push({
      name: "Playwright",
      status: "fail",
      message: "Not found",
      fix: "Run `npx playwright install --with-deps`"
    });
  }
}

// Check 6: Playwright browsers installed
function checkPlaywrightBrowsers() {
  // Check if chromium binary exists
  const playwrightPath = join(process.env.HOME || "", "Library", "Caches", "ms-playwright");

  if (existsSync(playwrightPath)) {
    results.push({
      name: "Playwright Browsers",
      status: "pass",
      message: "Chromium installed"
    });
  } else {
    results.push({
      name: "Playwright Browsers",
      status: "warn",
      message: "Browsers may not be installed",
      fix: "Run `npx playwright install --with-deps chromium`"
    });
  }
}

// Check 7: Codex CLI (optional)
function checkCodexCLI() {
  const { stdout, success } = runCommand("codex --version");
  if (success) {
    results.push({
      name: "Codex CLI (Optional)",
      status: "pass",
      message: `Installed (${stdout})`
    });
  } else {
    results.push({
      name: "Codex CLI (Optional)",
      status: "warn",
      message: "Not installed (optional for cross-validation)",
      fix: "Install from Codex.ai if you want dual-vision validation"
    });
  }
}

// Check 8: Codex authentication (optional)
function checkCodexAuth() {
  const codexConfigPath = join(process.env.HOME || "", ".codex", "config.toml");
  if (existsSync(codexConfigPath)) {
    results.push({
      name: "Codex Authentication (Optional)",
      status: "pass",
      message: "~/.codex/config.toml found"
    });
  } else {
    results.push({
      name: "Codex Authentication (Optional)",
      status: "warn",
      message: "Not configured (optional)",
      fix: "Run `codex login` if you want to use Codex validation"
    });
  }
}

// Check 9: Project structure
function checkProjectStructure() {
  const requiredDirs = ["apps/agent-loop", "packages/core", "packages/plugins", "packages/render", "packages/ai"];
  const missingDirs = requiredDirs.filter(dir => !existsSync(dir));

  if (missingDirs.length === 0) {
    results.push({
      name: "Project Structure",
      status: "pass",
      message: "All required packages present"
    });
  } else {
    results.push({
      name: "Project Structure",
      status: "fail",
      message: `Missing directories: ${missingDirs.join(", ")}`,
      fix: "Ensure you're running from project root and all packages are present"
    });
  }
}

// Check 10: Node modules installed
function checkNodeModules() {
  if (existsSync("node_modules")) {
    results.push({
      name: "Dependencies",
      status: "pass",
      message: "node_modules/ exists"
    });
  } else {
    results.push({
      name: "Dependencies",
      status: "fail",
      message: "node_modules/ not found",
      fix: "Run `bun install` from project root"
    });
  }
}

// Run all checks
console.log("🔍 ADLS Setup Verification\n");
console.log("=".repeat(70));
console.log("");

checkBun();
checkClaudeCLI();
checkClaudeAuth();
checkClaudeTerms();
checkPlaywright();
checkPlaywrightBrowsers();
checkCodexCLI();
checkCodexAuth();
checkProjectStructure();
checkNodeModules();

// Display results
console.log("\n" + "=".repeat(70));
console.log("\n📊 Results:\n");

const passCount = results.filter(r => r.status === "pass").length;
const warnCount = results.filter(r => r.status === "warn").length;
const failCount = results.filter(r => r.status === "fail").length;

for (const result of results) {
  const icon = result.status === "pass" ? "✅" : result.status === "warn" ? "⚠️ " : "❌";
  const statusColor = result.status === "pass" ? "" : result.status === "warn" ? "(OPTIONAL)" : "(REQUIRED)";

  console.log(`${icon} ${result.name}: ${result.message} ${statusColor}`);

  if (result.fix) {
    console.log(`   → Fix: ${result.fix}`);
  }
}

console.log("\n" + "=".repeat(70));
console.log(`\n📈 Summary: ${passCount} passed, ${warnCount} warnings, ${failCount} failed\n`);

// Exit with appropriate code
if (failCount > 0) {
  console.log("❌ Setup incomplete. Fix required items above before running ADLS validation.\n");
  process.exit(1);
} else if (warnCount > 0) {
  console.log("⚠️  Setup mostly complete. Optional items missing (see warnings above).\n");
  console.log("✓ You can run ADLS validation, but some features may be unavailable.\n");
  process.exit(0);
} else {
  console.log("✅ Setup complete! Ready to run ADLS validation.\n");
  process.exit(0);
}
