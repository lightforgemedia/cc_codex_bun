import Anthropic from "@anthropic-ai/sdk";

console.log("Testing Claude SDK authentication...");
console.log("ANTHROPIC_API_KEY env var:", process.env.ANTHROPIC_API_KEY ? "SET" : "NOT SET");
console.log("");

try {
  const anthropic = new Anthropic();
  console.log("✓ Anthropic client created successfully");

  // Try a simple API call
  const msg = await anthropic.messages.create({
    model: "claude-3-5-sonnet-latest",
    max_tokens: 50,
    messages: [{
      role: "user",
      content: "Reply with just 'Authentication working'"
    }]
  });

  console.log("✓ API call successful!");
  console.log("Response:", msg.content[0].type === "text" ? msg.content[0].text : "");

} catch (error) {
  console.error("✗ Authentication failed!");
  console.error("Error:", error instanceof Error ? error.message : String(error));
  process.exit(1);
}
