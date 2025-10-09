/**
 * Claude Agent SDK wrapper
 *
 * This module uses the @anthropic-ai/claude-agent-sdk package which uses
 * Claude Code session credentials from ~/.claude.json. No API key is required.
 *
 * Note: The Agent SDK uses a different API pattern than @anthropic-ai/sdk.
 * Instead of client.messages.create(), it uses the query() function which
 * accepts either string prompts or async iterables of SDKUserMessage objects.
 *
 * IMPORTANT: Uses permissionMode: 'bypassPermissions' for automation mode.
 * This allows non-interactive execution without permission prompts.
 *
 * Known Issue: If Claude CLI requires terms acceptance, the SDK will fail
 * with "process exited with code 1" even with bypassPermissions mode.
 */

import { query } from "@anthropic-ai/claude-agent-sdk";
import type { SDKUserMessage, SDKAssistantMessage, SDKMessage } from "@anthropic-ai/claude-agent-sdk";

/**
 * Result from Claude text query
 */
export interface TextQueryResult {
  success: true;
  message: SDKAssistantMessage;
  textContent: string;
  tokensUsed?: number;
}

export interface TextQueryError {
  success: false;
  error: string;
  responses: SDKMessage[];
}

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
 * Query Claude with a text prompt using the Agent SDK
 *
 * Uses the query() function with a simple string prompt.
 *
 * @param promptText - The prompt to send to Claude
 * @param options - Optional configuration (model, maxTokens)
 * @returns TextQueryResult on success, TextQueryError on failure
 */
export async function claudeTextQuery(
  promptText: string,
  options: {
    model?: string;
    maxTurns?: number;
  } = {}
): Promise<TextQueryResult | TextQueryError> {
  const responses: SDKMessage[] = [];
  let stderrOutput = "";

  try {
    for await (const msg of query({
      prompt: promptText,
      options: {
        model: options.model || process.env.CLAUDE_MODEL || "claude-sonnet-4-5-20250929",
        maxTurns: options.maxTurns || 1,
        permissionMode: 'bypassPermissions',  // Enable automation mode
        stderr: (data: string) => {
          stderrOutput += data;
        }
      }
    })) {
      responses.push(msg);
    }

    // Find the assistant message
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
      textContent: extractTextContent(assistantMsg),
      // TODO: Extract token usage from message if available
    };
  } catch (error) {
    // Check stderr for specific error conditions
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Terms acceptance required
    if (stderrOutput.includes('ACTION REQUIRED') || stderrOutput.includes('Terms') || stderrOutput.includes('Privacy Policy')) {
      return {
        success: false,
        error: `Claude Code requires terms acceptance.\n\nRun 'claude' interactively in a terminal to accept updated privacy policy terms.\n\nStderr: ${stderrOutput}`,
        responses: []
      };
    }

    // Return error with stderr context if available
    return {
      success: false,
      error: stderrOutput ? `${errorMessage}\n\nStderr: ${stderrOutput}` : errorMessage,
      responses: []
    };
  }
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

  // Collect the response and stderr output
  const responses: SDKMessage[] = [];
  let stderrOutput = "";

  try {

    for await (const msg of query({
      prompt: createImageMessage(),
      options: {
        model: process.env.CLAUDE_VISION_MODEL ?? "claude-3-5-sonnet-latest",
        maxTurns: 1,
        permissionMode: 'bypassPermissions',  // Enable automation mode (non-interactive)
        stderr: (data: string) => {
          stderrOutput += data;
        }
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
    // Check stderr for specific error conditions
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Terms acceptance required
    if (stderrOutput.includes('ACTION REQUIRED') || stderrOutput.includes('Terms') || stderrOutput.includes('Privacy Policy')) {
      return {
        success: false,
        error: `Claude Code requires terms acceptance.\n\nRun 'claude' interactively in a terminal to accept updated privacy policy terms.\n\nAfter accepting, vision validation will work normally.\n\nStderr: ${stderrOutput}`,
        responses: []
      };
    }

    // Return error with stderr context if available
    return {
      success: false,
      error: stderrOutput ? `${errorMessage}\n\nStderr: ${stderrOutput}` : errorMessage,
      responses: []
    };
  }
}
