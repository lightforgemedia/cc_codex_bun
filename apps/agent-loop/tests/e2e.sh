#!/usr/bin/env bash
#
# E2E Tests for ADLS Agent Loop
#
# Tests the complete VERIFY→REVIEW validation workflow
#

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test counters
TESTS_RUN=0
TESTS_PASSED=0
TESTS_FAILED=0

# Log functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

# Test helper
run_test() {
    local test_name="$1"
    local expected_exit_code="$2"
    shift 2
    local command=("$@")

    TESTS_RUN=$((TESTS_RUN + 1))

    log_info "Running test: $test_name"

    set +e
    "${command[@]}"
    local actual_exit_code=$?
    set -e

    if [ "$actual_exit_code" -eq "$expected_exit_code" ]; then
        TESTS_PASSED=$((TESTS_PASSED + 1))
        log_info "✅ PASS: $test_name"
        return 0
    else
        TESTS_FAILED=$((TESTS_FAILED + 1))
        log_error "❌ FAIL: $test_name (expected exit $expected_exit_code, got $actual_exit_code)"
        return 1
    fi
}

# Cleanup function
cleanup() {
    log_info "Cleaning up test artifacts..."
    rm -rf .agent-loop/test-*
}

trap cleanup EXIT

# Setup
log_info "Starting E2E tests..."
log_info "Working directory: $(pwd)"

export CODEX_CLI_DISABLED=true
export GITHUB_ESCALATION_DISABLED=true

# Test 1: Valid page validation (DevTools should pass deterministically)
log_info ""
log_info "=== Test 1: Valid page validation ==="
CODEX_CLI_DISABLED=true GITHUB_ESCALATION_DISABLED=true bun apps/agent-loop/src/main.ts examples/wordsearch/page.html 9001 > /dev/null 2>&1 || true

if grep -q "devtools-inspector.*PASS" .agent-loop/validation-reports/issue-9001-devtools-inspector.md 2>/dev/null; then
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_PASSED=$((TESTS_PASSED + 1))
    log_info "✅ PASS: Valid page DevTools validation passed"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    log_error "❌ FAIL: Valid page DevTools validation failed"
fi

# Test 2: Invalid margins should fail DevTools check
log_info ""
log_info "=== Test 2: Invalid margins validation ==="
CODEX_CLI_DISABLED=true GITHUB_ESCALATION_DISABLED=true bun apps/agent-loop/src/main.ts examples/wordsearch/bad-margins.html 9002 > /dev/null 2>&1 || true

if grep -q "puzzle-grid margins too small" .agent-loop/validation-reports/issue-9002-devtools-inspector.md 2>/dev/null; then
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_PASSED=$((TESTS_PASSED + 1))
    log_info "✅ PASS: Invalid margins detected by DevTools"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    log_error "❌ FAIL: Invalid margins not detected"
fi

# Test 3: Verify combined report generation
log_info ""
log_info "=== Test 3: Combined report generation ==="
CODEX_CLI_DISABLED=true GITHUB_ESCALATION_DISABLED=true bun apps/agent-loop/src/main.ts examples/wordsearch/page.html 9003 > /dev/null 2>&1 || true

if [ -f ".agent-loop/validation-reports/issue-9003-combined.md" ]; then
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_PASSED=$((TESTS_PASSED + 1))
    log_info "✅ PASS: Combined report generated"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    log_error "❌ FAIL: Combined report not found"
fi

# Test 4: Verify individual reports generation
log_info ""
log_info "=== Test 4: Individual reports generation ==="
if [ -f ".agent-loop/validation-reports/issue-9003-visual-validation.md" ] && \
   [ -f ".agent-loop/validation-reports/issue-9003-devtools-inspector.md" ]; then
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_PASSED=$((TESTS_PASSED + 1))
    log_info "✅ PASS: Individual reports generated"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    log_error "❌ FAIL: Individual reports not found"
fi

# Test 5: Verify artifact generation
log_info ""
log_info "=== Test 5: Artifact generation ==="
if [ -f ".agent-loop/artifacts/9003-screenshot.png" ] && \
   [ -f ".agent-loop/artifacts/9003-findings.json" ] && \
   [ -f ".agent-loop/artifacts/9003.log" ]; then
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_PASSED=$((TESTS_PASSED + 1))
    log_info "✅ PASS: Artifacts generated"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    log_error "❌ FAIL: Artifacts not found"
fi

# Test 6: Verify findings JSON structure
log_info ""
log_info "=== Test 6: Findings JSON structure ==="
if command -v jq &> /dev/null; then
    if jq -e '.findings | length > 0' .agent-loop/artifacts/9003-findings.json > /dev/null 2>&1; then
        TESTS_RUN=$((TESTS_RUN + 1))
        TESTS_PASSED=$((TESTS_PASSED + 1))
        log_info "✅ PASS: Findings JSON is valid"
    else
        TESTS_RUN=$((TESTS_RUN + 1))
        TESTS_FAILED=$((TESTS_FAILED + 1))
        log_error "❌ FAIL: Findings JSON is invalid"
    fi
else
    log_warn "⚠️  SKIP: jq not installed, skipping JSON validation"
fi

# Test 7: Verify report content
log_info ""
log_info "=== Test 7: Report content validation ==="
if grep -q "# Validation Report - Issue #9003" .agent-loop/validation-reports/issue-9003-combined.md && \
   grep -q "## Validators" .agent-loop/validation-reports/issue-9003-combined.md && \
   grep -q "## All Findings" .agent-loop/validation-reports/issue-9003-combined.md; then
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_PASSED=$((TESTS_PASSED + 1))
    log_info "✅ PASS: Report contains expected sections"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    log_error "❌ FAIL: Report missing expected sections"
fi

# Summary
log_info ""
log_info "======================================"
log_info "E2E Test Summary"
log_info "======================================"
log_info "Tests run:    $TESTS_RUN"
log_info "Tests passed: $TESTS_PASSED"
log_info "Tests failed: $TESTS_FAILED"
log_info "======================================"

if [ "$TESTS_FAILED" -eq 0 ]; then
    log_info "✅ All tests passed!"
    exit 0
else
    log_error "❌ Some tests failed"
    exit 1
fi
