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
import type { SDKUserMessage, SDKAssistantMessage, SDKMessage } from "@anthropic-ai/claude-agent-sdk";

/**
 * Result from Claude vision analysis
 */
export interface VisionAnalysisResult {
  success: true;
  message: SDKAssistantMessage;
  textContent: string;
}

export interface VisionAnalysisError {
  success: false;
  error: string;
  responses: SDKMessage[];
}

/**
 * Type guard to check if a message is an assistant message
 */
function isAssistantMessage(msg: SDKMessage): msg is SDKAssistantMessage {
  return msg.type === "assistant";
}

/**
 * Extract text content from an assistant message
 */
function extractTextContent(msg: SDKAssistantMessage): string {
  const textBlocks = msg.message.content.filter((block: any) => block.type === "text");
  return textBlocks.map((block: any) => block.text).join("\n");
}

/**
 * Analyze a PNG image using Claude's vision capabilities via the Agent SDK.
 *
 * Uses the query() function with an async iterable to pass image content.
 *
 * @returns VisionAnalysisResult on success, VisionAnalysisError on failure
 */
export async function claudeVisionAnalyzePng(
  pngBase64: string,
  promptText: string
): Promise<VisionAnalysisResult | VisionAnalysisError> {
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

  try {
    // Collect the response
    const responses: SDKMessage[] = [];

    for await (const msg of query({
      prompt: createImageMessage(),
      options: {
        model: process.env.CLAUDE_VISION_MODEL ?? "claude-3-5-sonnet-latest",
        maxTurns: 1
      }
    })) {
      responses.push(msg);
    }

    // Find the assistant message with type guard
    const assistantMsg = responses.find(isAssistantMessage);

    if (!assistantMsg) {
      return {
        success: false,
        error: "No assistant message received from Claude Agent SDK",
        responses
      };
    }

    return {
      success: true,
      message: assistantMsg,
      textContent: extractTextContent(assistantMsg)
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
      responses: []
    };
  }
}
