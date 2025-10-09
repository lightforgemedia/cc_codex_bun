#!/usr/bin/env bash
#
# Analyze retry event logs
#
# Provides insights into retry patterns, success rates, and common failure sources
#

set -euo pipefail

LOG_FILE="${1:-.agent-loop/retry-events.jsonl}"

if [ ! -f "$LOG_FILE" ]; then
  echo "❌ Log file not found: $LOG_FILE"
  echo "Usage: $0 [log-file]"
  exit 1
fi

echo "📊 Retry Loop Analysis"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Total events
echo "📈 Event Counts:"
echo "  Total events: $(wc -l < "$LOG_FILE" | tr -d ' ')"
echo "  Stage failures: $(jq -s 'map(select(.type == "stage_failure")) | length' "$LOG_FILE")"
echo "  Retry transitions: $(jq -s 'map(select(.type == "retry_transition")) | length' "$LOG_FILE")"
echo "  Retry successes: $(jq -s 'map(select(.type == "retry_success")) | length' "$LOG_FILE")"
echo "  Max attempts exceeded: $(jq -s 'map(select(.type == "max_attempts")) | length' "$LOG_FILE")"
echo ""

# Failure sources
echo "🔍 Failure Sources:"
echo "  Verify errors: $(jq -s 'map(select(.findings.sources.verify > 0)) | length' "$LOG_FILE")"
echo "  Review errors: $(jq -s 'map(select(.findings.sources.review > 0)) | length' "$LOG_FILE")"
echo "  Both (merged): $(jq -s 'map(select(.findings.sources.verify > 0 and .findings.sources.review > 0)) | length' "$LOG_FILE")"
echo ""

# Stage breakdown
echo "📋 Failures by Stage:"
jq -s 'group_by(.stage) | map({stage: .[0].stage, count: length}) | .[] | "  \(.stage): \(.count)"' "$LOG_FILE" | tr -d '"'
echo ""

# Success rate
TOTAL_ATTEMPTS=$(jq -s 'map(select(.type == "retry_transition")) | length' "$LOG_FILE")
SUCCESSES=$(jq -s 'map(select(.type == "retry_success")) | length' "$LOG_FILE")

if [ "$TOTAL_ATTEMPTS" -gt 0 ]; then
  SUCCESS_RATE=$(echo "scale=1; $SUCCESSES * 100 / $TOTAL_ATTEMPTS" | bc)
  echo "✅ Success Rate: $SUCCESS_RATE% ($SUCCESSES/$TOTAL_ATTEMPTS successful retries)"
else
  echo "✅ Success Rate: N/A (no retries yet)"
fi
echo ""

# Recent events
echo "🕐 Recent Events (last 5):"
jq -s '.[-5:][] | "  [\(.type)] Issue #\(.issueId) - \(.stage) (attempt \(.attempt)/\(.maxAttempts))"' "$LOG_FILE" | tr -d '"'
echo ""

# Detailed view option
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "💡 For detailed view, run:"
echo "   cat $LOG_FILE | jq ."
echo ""
echo "💡 To watch live:"
echo "   tail -f $LOG_FILE | jq ."
