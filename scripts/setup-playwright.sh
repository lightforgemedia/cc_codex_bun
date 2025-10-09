#!/usr/bin/env bash
# Setup Playwright browsers for ADLS project
#
# This script explicitly installs Playwright Chromium browsers.
# While Playwright can auto-install during package installation,
# explicit installation ensures browsers are available in the
# user's environment (not just the build environment).
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "🔧 Setting up Playwright for ADLS..."
echo ""

# Check prerequisites
if ! command -v bun &> /dev/null; then
    echo "❌ Bun not found in PATH"
    echo "   Add to PATH: export PATH=\"\$HOME/.bun/bin:\$PATH\""
    exit 1
fi

echo "✓ Bun found: $(bun --version)"
echo ""

# Install Playwright browsers explicitly
echo "📦 Installing Playwright browsers (Chromium 1194)..."
echo ""

# Use bunx (or npx) to run playwright install
if command -v bunx &> /dev/null; then
    bunx playwright install --with-deps chromium
else
    npx playwright install --with-deps chromium
fi

echo ""
echo "✅ Playwright setup complete!"
echo ""

# Verify installation
CHROMIUM_PATH="$HOME/Library/Caches/ms-playwright/chromium-1194/chrome-mac/Chromium.app/Contents/MacOS/Chromium"
if [ -f "$CHROMIUM_PATH" ]; then
    echo "✓ Chromium binary found: $CHROMIUM_PATH"
    echo "✓ Size: $(du -h "$CHROMIUM_PATH" | cut -f1)"
else
    echo "⚠️  Chromium binary not found at expected location"
    echo "   Expected: $CHROMIUM_PATH"
    echo "   Installed browsers:"
    ls -1 "$HOME/Library/Caches/ms-playwright/" | grep chromium || echo "   (none)"
fi

echo ""
echo "🧪 Running quick test..."

# Create temp test file
cat > /tmp/playwright-test-$$.ts << 'TESTEOF'
import { chromium } from "playwright";
try {
  const browser = await chromium.launch({ headless: true });
  console.log("✓ Browser launched successfully");
  await browser.close();
  console.log("✓ Browser closed successfully");
  process.exit(0);
} catch (error) {
  console.error("✗ Browser launch failed:");
  console.error(error.message);
  process.exit(1);
}
TESTEOF

bun /tmp/playwright-test-$$.ts
rm -f /tmp/playwright-test-$$.ts

echo ""
echo "✅ All checks passed! You can now run ./smoke-tests.sh"
