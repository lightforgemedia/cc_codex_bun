/**
 * Claude Agent SDK wrapper
 *
 * This module uses the @anthropic-ai/claude-agent-sdk package which uses
 * Claude Code/Claude Desktop credentials. No API key is required when the
 * developer is logged in via Claude Code.
 *
 * Note: The Agent SDK uses a different API pattern than @anthropic-ai/sdk.
 * Instead of client.messages.create(), it uses the query() function which
 * accepts either string prompts or async iterables of SDKUserMessage objects.
 */

import { query } from "@anthropic-ai/claude-agent-sdk";
import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";

/**
 * Analyze a PNG image using Claude's vision capabilities via the Agent SDK.
 *
 * Uses the query() function with an async iterable to pass image content.
 */
export async function claudeVisionAnalyzePng(pngBase64: string, promptText: string): Promise<any> {
  // Create an async iterable that yields a single SDKUserMessage with image content
  async function* createImageMessage(): AsyncIterable<SDKUserMessage> {
    yield {
      type: "user",
      message: {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: pngBase64
            }
          },
          { type: "text", text: promptText }
        ]
      },
      parent_tool_use_id: null,
      session_id: `vision-${Date.now()}`,
    };
  }

  // Collect the response
  const responses: any[] = [];

  for await (const msg of query({
    prompt: createImageMessage(),
    options: {
      model: process.env.CLAUDE_VISION_MODEL ?? "claude-3-5-sonnet-latest",
      maxTurns: 1
    }
  })) {
    responses.push(msg);
  }

  // Return the last assistant message or the full response array
  const assistantMsg = responses.find(m => m.type === "assistant");
  return assistantMsg || responses;
}
