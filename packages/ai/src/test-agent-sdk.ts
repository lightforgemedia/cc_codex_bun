#!/usr/bin/env bun
/**
 * Smoke test for Claude Agent SDK integration
 * Tests that the SDK loads and has the expected API shape
 */

async function testAgentSDK() {
  console.log("Testing Claude Agent SDK integration...\n");

  try {
    // Test 1: SDK can be imported
    console.log("1. Testing SDK import...");
    const sdk: any = await import("@anthropic-ai/claude-agent-sdk");
    console.log("   ✓ SDK imported successfully");

    // Test 2: Check available exports
    console.log("\n2. Checking available exports:");
    const exports = Object.keys(sdk).filter(k => !k.startsWith('_'));
    console.log(`   Found ${exports.length} exports:`, exports);

    // Test 3: Try to create a client
    console.log("\n3. Testing client factory...");
    let client;

    if (typeof sdk.createClaudeClient === "function") {
      console.log("   Found: createClaudeClient()");
      client = sdk.createClaudeClient();
    } else if (sdk.ClaudeCode && typeof sdk.ClaudeCode.create === "function") {
      console.log("   Found: ClaudeCode.create()");
      client = sdk.ClaudeCode.create();
    } else if (typeof sdk.default === "function") {
      console.log("   Found: default()");
      client = sdk.default();
    } else {
      throw new Error("No supported client factory found");
    }
    console.log("   ✓ Client created");

    // Test 4: Check client API shape
    console.log("\n4. Checking client API shape...");
    if (!client) {
      throw new Error("Client is null or undefined");
    }

    const hasMessages = !!client.messages;
    const hasCreate = hasMessages && typeof client.messages.create === "function";

    console.log(`   - Has 'messages' property: ${hasMessages}`);
    console.log(`   - Has 'messages.create()' method: ${hasCreate}`);

    if (!hasCreate) {
      throw new Error("Client does not have expected messages.create() method");
    }
    console.log("   ✓ Client has expected API shape");

    // Test 5: Try a minimal API call
    console.log("\n5. Testing minimal API call...");
    const response = await client.messages.create({
      model: "claude-3-5-sonnet-latest",
      max_tokens: 20,
      messages: [{
        role: "user",
        content: "Reply with just 'OK'"
      }]
    });

    console.log("   ✓ API call succeeded");
    console.log(`   Response type: ${response.content?.[0]?.type || 'unknown'}`);
    if (response.content?.[0]?.type === "text") {
      console.log(`   Response text: "${response.content[0].text}"`);
    }

    console.log("\n✅ All tests passed! Claude Agent SDK is working correctly.\n");
    return true;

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

testAgentSDK();
