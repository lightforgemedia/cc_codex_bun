import { spawn } from "node:child_process";

async function runCodex(args: string[], stdin?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("codex", args, { stdio: ["pipe", "pipe", "inherit"], env: process.env });
    let out = "";
    child.stdout.on("data", chunk => { out += chunk.toString(); });
    child.on("close", code => {
      if (code === 0) resolve(out.trim());
      else reject(new Error(`codex exited with ${code}`));
    });
    child.on("error", reject);
    if (stdin) {
      child.stdin.write(stdin);
    }
    child.stdin.end();
  });
}

export async function codexVisionAnalyzePng(pngBase64: string, prompt: string) {
  const payload = {
    input: [{
      role: "user",
      content: [
        { type: "input_text", text: prompt },
        { type: "input_image", image_base64: pngBase64 }
      ]
    }]
  };

  return runCodex([
    "responses.create",
    "--model", process.env.CODEX_MODEL ?? "gpt-5-codex",
    "--json"
  ], JSON.stringify(payload));
}

export async function codexTextResponse(prompt: string) {
  const payload = { input: [{ role: "user", content: prompt }] };
  return runCodex([
    "responses.create",
    "--model", process.env.CODEX_MODEL ?? "gpt-5-codex",
    "--json"
  ], JSON.stringify(payload));
}
