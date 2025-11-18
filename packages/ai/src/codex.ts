import { spawn } from "node:child_process";
import { writeFileSync, unlinkSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

/**
 * Run Codex CLI and capture JSONL output
 * @param args CLI arguments
 * @param stdin Optional stdin input
 * @param timeoutMs Timeout in milliseconds (default: 600000 = 10min)
 * @returns Array of parsed JSON events
 */
async function runCodexExec(args: string[], stdin?: string, timeoutMs: number = 600000): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const child = spawn("codex", args, { stdio: ["pipe", "pipe", "pipe"], env: process.env });
    let out = "";
    let err = "";
    let finished = false;

    // Set timeout
    const timeout = setTimeout(() => {
      if (!finished) {
        finished = true;
        child.kill("SIGTERM");
        reject(new Error(`Codex CLI timeout after ${timeoutMs}ms\nStderr: ${err}\nStdout so far: ${out.slice(0, 500)}`));
      }
    }, timeoutMs);

    child.stdout.on("data", chunk => { out += chunk.toString(); });
    child.stderr.on("data", chunk => { err += chunk.toString(); });
    child.on("close", code => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);

      if (code !== 0) {
        reject(new Error(`codex exited with ${code}\nStderr: ${err}`));
        return;
      }

      // Parse JSONL output
      try {
        const events = out.trim().split("\n").filter(line => line.trim()).map(line => JSON.parse(line));
        resolve(events);
      } catch (parseError) {
        reject(new Error(`Failed to parse Codex JSONL output: ${parseError instanceof Error ? parseError.message : String(parseError)}`));
      }
    });
    child.on("error", err => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      reject(err);
    });
    if (stdin) {
      child.stdin.write(stdin);
    }
    child.stdin.end();
  });
}

/**
 * Extract final text response from Codex JSONL events
 * Supports --experimental-json format
 */
function extractTextFromEvents(events: any[]): string {
  // FORMAT: {type: "item.completed", item: {id: "item_1", item_type: "assistant_message", text: "..."}}
  // Also handles: {type: "error", message: "..."}

  let errorMessages: string[] = [];

  for (const event of events) {
    // Handle item.completed with assistant_message (contains the response)
    if (event.type === "item.completed" && event.item?.item_type === "assistant_message") {
      return event.item.text;
    }

    // Handle error events
    if (event.type === "error" && event.message) {
      errorMessages.push(event.message);
    }
  }

  // Check for fatal errors
  const fatalErrors = errorMessages.filter(msg =>
    msg.includes("Unsupported model") ||
    msg.includes("Bad Request") ||
    !msg.includes("retrying")
  );

  if (fatalErrors.length > 0) {
    throw new Error(`Codex error: ${fatalErrors[0]}`);
  }

  // Fallback: return raw JSON if we can't parse
  throw new Error(`Could not extract text from Codex events. Events: ${JSON.stringify(events.slice(0, 5), null, 2)}`);
}

/**
 * Run Codex vision analysis on a PNG image
 * @param pngBase64 Base64-encoded PNG data
 * @param prompt Text prompt for the analysis
 * @returns Text response from Codex
 */
export async function codexVisionAnalyzePng(pngBase64: string, prompt: string): Promise<string> {
  // Create temp directory and file for the PNG
  const tempDir = mkdtempSync(join(tmpdir(), "codex-vision-"));
  const pngPath = join(tempDir, "image.png");

  try {
    // Write PNG to temp file
    const pngBuffer = Buffer.from(pngBase64, "base64");
    writeFileSync(pngPath, pngBuffer);

    // Run codex exec with image
    const args = [
      "exec",
      "--model", process.env.CODEX_MODEL ?? "gpt-5-codex",
      "--image", pngPath,
      "--experimental-json",
      prompt
    ];

    const events = await runCodexExec(args);
    return extractTextFromEvents(events);

  } finally {
    // Clean up temp files
    try {
      unlinkSync(pngPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

/**
 * Run Codex text analysis
 * @param prompt Text prompt
 * @param options Optional configuration
 * @returns Text response from Codex
 */
export async function codexTextResponse(
  prompt: string,
  options?: {
    timeout?: number;
    model?: string;
    reasoningEffort?: "low" | "medium" | "high";
  }
): Promise<string> {
  const args = [
    "exec",
    "--model", options?.model || process.env.CODEX_MODEL || "gpt-5-codex",
    "--experimental-json",
    "--skip-git-repo-check"
  ];

  // Add reasoning effort flag if specified
  if (options?.reasoningEffort) {
    args.push("-c", `reasoning.effort=${options.reasoningEffort}`);
  }

  // Pass prompt as command-line argument (cleaner than stdin)
  // macOS ARG_MAX is typically 256KB+ which is sufficient for code review prompts
  // If prompts exceed 200KB, we should chunk the review or use a different approach
  if (prompt.length > 200000) {
    throw new Error(`Prompt too large (${prompt.length} bytes). Maximum 200KB for command-line args.`);
  }

  args.push(prompt);

  const timeout = options?.timeout || 600000;  // Default 10 minutes
  const events = await runCodexExec(args, undefined, timeout);
  return extractTextFromEvents(events);
}
