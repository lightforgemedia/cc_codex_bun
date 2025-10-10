/**
 * Embedded dashboard HTML
 * Single-page real-time monitoring interface
 */

export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ADLS Dashboard</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
        'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
      background: #0d1117;
      color: #c9d1d9;
      padding: 20px;
      line-height: 1.6;
    }

    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 30px;
      padding: 20px;
      background: #161b22;
      border-radius: 8px;
      border: 1px solid #30363d;
    }

    h1 {
      font-size: 1.5em;
      font-weight: 600;
    }

    .status {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .status-indicator {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      animation: pulse 2s ease-in-out infinite;
    }

    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }

    .healthy { background: #3fb950; }
    .degraded { background: #d29922; }
    .unhealthy { background: #f85149; }
    .connecting { background: #8b949e; }

    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 20px;
      margin-bottom: 30px;
    }

    .metric-card {
      background: #161b22;
      padding: 20px;
      border-radius: 8px;
      border: 1px solid #30363d;
    }

    .metric-label {
      color: #8b949e;
      font-size: 0.9em;
      margin-bottom: 10px;
    }

    .metric-value {
      font-size: 2em;
      font-weight: bold;
      color: #58a6ff;
    }

    .metric-sub {
      font-size: 0.85em;
      color: #8b949e;
      margin-top: 5px;
    }

    .issue-queue {
      background: #161b22;
      padding: 20px;
      border-radius: 8px;
      border: 1px solid #30363d;
    }

    .queue-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }

    .queue-header h2 {
      font-size: 1.2em;
      font-weight: 600;
    }

    .queue-count {
      color: #8b949e;
      font-size: 0.9em;
    }

    .issue-item {
      padding: 15px;
      border-bottom: 1px solid #30363d;
      display: flex;
      justify-content: space-between;
      align-items: center;
      transition: background 0.2s;
    }

    .issue-item:hover {
      background: #1c2128;
    }

    .issue-item:last-child {
      border-bottom: none;
    }

    .issue-info {
      flex: 1;
    }

    .issue-title {
      font-weight: 500;
      margin-bottom: 5px;
    }

    .issue-id {
      color: #58a6ff;
      margin-right: 8px;
    }

    .issue-meta {
      font-size: 0.85em;
      color: #8b949e;
    }

    .stage-badge {
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 0.85em;
      text-transform: uppercase;
      font-weight: 600;
      white-space: nowrap;
    }

    .stage-ready { background: #1f6feb; color: #fff; }
    .stage-plan { background: #8957e5; color: #fff; }
    .stage-implement { background: #d29922; color: #000; }
    .stage-verify { background: #da3633; color: #fff; }
    .stage-review { background: #f778ba; color: #000; }
    .stage-integrate { background: #56d364; color: #000; }
    .stage-done { background: #3fb950; color: #fff; }
    .stage-failed { background: #f85149; color: #fff; }

    .progress-bar {
      width: 100%;
      height: 6px;
      background: #21262d;
      border-radius: 3px;
      overflow: hidden;
      margin-top: 8px;
    }

    .progress-fill {
      height: 100%;
      background: linear-gradient(90deg, #58a6ff, #1f6feb);
      transition: width 0.3s ease;
    }

    .empty-state {
      text-align: center;
      padding: 40px;
      color: #8b949e;
    }

    .footer {
      margin-top: 30px;
      padding-top: 20px;
      border-top: 1px solid #30363d;
      text-align: center;
      color: #8b949e;
      font-size: 0.85em;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>🤖 ADLS Autonomous Loop</h1>
    <div class="status">
      <span class="status-indicator connecting" id="status-indicator"></span>
      <span id="status-text">Connecting...</span>
    </div>
  </div>

  <div class="metrics">
    <div class="metric-card">
      <div class="metric-label">Success Rate</div>
      <div class="metric-value" id="success-rate">--</div>
      <div class="metric-sub" id="success-sub">-- completed</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total Issues</div>
      <div class="metric-value" id="total-issues">--</div>
      <div class="metric-sub" id="issues-sub">-- in queue</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Avg Duration</div>
      <div class="metric-value" id="avg-duration">--</div>
      <div class="metric-sub">seconds per issue</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total Cost</div>
      <div class="metric-value" id="total-cost">--</div>
      <div class="metric-sub">API usage</div>
    </div>
  </div>

  <div class="issue-queue">
    <div class="queue-header">
      <h2>Issue Queue</h2>
      <span class="queue-count" id="queue-count">0 issues</span>
    </div>
    <div id="issue-list">
      <div class="empty-state">No issues in queue</div>
    </div>
  </div>

  <div class="footer">
    Real-time monitoring • Updates every 5 seconds • WebSocket connected
  </div>

  <script>
    const HOST = window.location.host;
    let ws = null;
    let reconnectTimer = null;

    function connect() {
      ws = new WebSocket(\`ws://\${HOST}/ws\`);

      ws.onopen = () => {
        console.log('🔌 Connected to ADLS');
        updateStatus('healthy', 'Connected');
        ws.send(JSON.stringify({ type: 'subscribe', channels: ['all'] }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'init') {
            updateDashboard(msg.data);
          }

          if (msg.type === 'issue:progress') {
            updateIssue(msg.data);
          }

          if (msg.type === 'metrics:update') {
            updateMetrics(msg.data);
          }
        } catch (error) {
          console.error('Message parse error:', error);
        }
      };

      ws.onclose = () => {
        console.log('🔌 Disconnected, reconnecting in 5s...');
        updateStatus('connecting', 'Reconnecting...');
        reconnectTimer = setTimeout(connect, 5000);
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        updateStatus('unhealthy', 'Connection error');
      };
    }

    function updateStatus(health, text) {
      const indicator = document.getElementById('status-indicator');
      const statusText = document.getElementById('status-text');

      indicator.className = \`status-indicator \${health}\`;
      statusText.textContent = text;
    }

    function updateDashboard(data) {
      if (data.queue) {
        renderIssueList(data.queue);
      }
      if (data.metrics) {
        renderMetrics(data.metrics, data.queue);
      }
      if (data.health) {
        updateStatus(data.health, data.health.charAt(0).toUpperCase() + data.health.slice(1));
      }
    }

    function updateIssue(data) {
      // Fetch fresh state via polling fallback or wait for next metrics update
      // For now, this triggers a full refresh on next metrics broadcast
    }

    function updateMetrics(data) {
      if (data.metrics) {
        renderMetrics(data.metrics, data.queue);
      }
      if (data.health) {
        updateStatus(data.health, data.health.charAt(0).toUpperCase() + data.health.slice(1));
      }
    }

    function renderMetrics(metrics, queueData) {
      document.getElementById('success-rate').textContent =
        \`\${(metrics.successRate * 100).toFixed(1)}%\`;
      document.getElementById('success-sub').textContent =
        \`\${metrics.completedIssues} completed\`;

      document.getElementById('total-issues').textContent =
        metrics.totalIssues || 0;
      document.getElementById('issues-sub').textContent =
        queueData ? \`\${queueData.pending || 0} in queue\` : '0 in queue';

      document.getElementById('avg-duration').textContent =
        metrics.avgDuration ? \`\${metrics.avgDuration}s\` : '--';

      document.getElementById('total-cost').textContent =
        \`$\${metrics.totalCost.toFixed(2)}\`;
    }

    function renderIssueList(issues) {
      const listEl = document.getElementById('issue-list');
      const countEl = document.getElementById('queue-count');

      if (!Array.isArray(issues) || issues.length === 0) {
        listEl.innerHTML = '<div class="empty-state">No issues in queue</div>';
        countEl.textContent = '0 issues';
        return;
      }

      countEl.textContent = \`\${issues.length} issue\${issues.length === 1 ? '' : 's'}\`;

      listEl.innerHTML = issues.map(issue => {
        const progress = getProgress(issue.state);
        return \`
          <div class="issue-item">
            <div class="issue-info">
              <div class="issue-title">
                <span class="issue-id">#\${issue.id}</span>
                \${escapeHtml(issue.title)}
              </div>
              <div class="issue-meta">
                Priority: \${issue.priority || 0} • Attempts: \${issue.metadata?.attempts || 0}/\${issue.metadata?.maxAttempts || 3}
              </div>
              <div class="progress-bar">
                <div class="progress-fill" style="width: \${progress}%"></div>
              </div>
            </div>
            <span class="stage-badge stage-\${issue.state}">\${issue.state}</span>
          </div>
        \`;
      }).join('');
    }

    function getProgress(state) {
      const stages = ['ready', 'plan', 'implement', 'verify', 'review', 'integrate', 'done'];
      const index = stages.indexOf(state);
      if (index >= 0) {
        return ((index + 1) / stages.length) * 100;
      }
      return state === 'failed' ? 100 : 0;
    }

    function escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }

    // Polling fallback if WebSocket fails
    async function pollStatus() {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();

        const issuesRes = await fetch('/api/issues');
        const issues = await issuesRes.json();

        updateDashboard({
          queue: issues,
          metrics: {
            successRate: 0,
            completedIssues: issues.filter(i => i.state === 'done').length,
            totalIssues: issues.length,
            avgDuration: 0,
            totalCost: 0,
          },
          health: data.health,
        });
      } catch (error) {
        console.error('Polling error:', error);
      }
    }

    // Start connection
    connect();

    // Fallback polling every 10s
    setInterval(() => {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        pollStatus();
      }
    }, 10000);
  </script>
</body>
</html>
`;
