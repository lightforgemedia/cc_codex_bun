/**
 * Embedded dashboard HTML (rich drill-down experience)
 */

export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ADLS Dashboard</title>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/ace/1.32.0/ace.js" crossorigin="anonymous"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/ace/1.32.0/ext-language_tools.js" crossorigin="anonymous"></script>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0d1117;
      --surface: #161b22;
      --surface-muted: rgba(13, 17, 23, 0.6);
      --border: #30363d;
      --primary: #c9d1d9;
      --secondary: #8b949e;
      --accent: #58a6ff;
      --success: #3fb950;
      --warning: #d29922;
      --error: #f85149;
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--primary);
      padding: 24px;
    }

    a { color: var(--accent); }

    .layout { display: flex; flex-direction: column; gap: 20px; min-height: 100vh; }

    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 22px 26px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.02);
    }

    .header h1 { font-size: 1.6rem; font-weight: 600; margin-bottom: 6px; }
    .subtitle { color: var(--secondary); font-size: 0.95rem; }

    .status {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 0.9rem;
    }
    .status-indicator {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      animation: pulse 2s ease-in-out infinite;
    }
    .status-indicator.healthy { background: var(--success); }
    .status-indicator.degraded { background: var(--warning); }
    .status-indicator.unhealthy { background: var(--error); }
    .status-indicator.connecting { background: var(--secondary); }

    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.6; }
    }

    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 18px;
    }
    .metric-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .metric-label { color: var(--secondary); font-size: 0.9rem; }
    .metric-value { font-size: 1.8rem; font-weight: 600; color: var(--accent); }
    .metric-sub { color: var(--secondary); font-size: 0.8rem; }

    .content {
      display: grid;
      grid-template-columns: 320px 1fr;
      gap: 18px;
      min-height: 520px;
    }

    .sidebar {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow: hidden;
    }

    .section-title {
      font-size: 0.95rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--secondary);
    }

    .issue-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
      overflow-y: auto;
      padding-right: 6px;
    }

    .issue-card {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      background: var(--surface-muted);
      display: flex;
      flex-direction: column;
      gap: 10px;
      cursor: pointer;
      transition: border-color 0.2s ease, background 0.2s ease;
      text-align: left;
    }
    .issue-card:hover { border-color: var(--accent); }
    .issue-card.active {
      border-color: var(--accent);
      background: rgba(56, 139, 253, 0.14);
    }

    .issue-title { font-weight: 600; font-size: 0.95rem; color: var(--primary); }
    .issue-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 0.78rem;
      color: var(--secondary);
    }

    .badge {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .badge.ready, .badge.plan, .badge.verify {
      color: var(--accent);
      background: rgba(88, 166, 255, 0.15);
    }
    .badge.implement { color: #f0883e; background: rgba(240, 136, 62, 0.16); }
    .badge.review { color: var(--warning); background: rgba(210, 153, 34, 0.16); }
    .badge.integrate { color: #79c0ff; background: rgba(121, 192, 255, 0.16); }
    .badge.done { color: var(--success); background: rgba(63, 185, 80, 0.16); }
    .badge.failed { color: var(--error); background: rgba(248, 81, 73, 0.16); }
    .badge.blocked { color: #f8c73e; background: rgba(248, 199, 62, 0.16); }

    .detail {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .detail-placeholder {
      padding: 60px;
      text-align: center;
      color: var(--secondary);
      flex: 1;
    }

    .detail-container { display: flex; flex-direction: column; height: 100%; }

    .detail-header {
      padding: 22px 24px;
      border-bottom: 1px solid var(--border);
      background: rgba(13, 17, 23, 0.92);
      display: flex;
      justify-content: space-between;
      gap: 16px;
    }

    .detail-title { font-size: 1.1rem; font-weight: 600; margin-bottom: 6px; }
    .detail-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 0.8rem;
      color: var(--secondary);
    }

    .detail-state {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
    }

    .detail-updated { font-size: 0.75rem; color: var(--secondary); }

    .tabs {
      display: flex;
      gap: 2px;
      padding: 0 24px;
      border-bottom: 1px solid var(--border);
      background: rgba(22, 27, 34, 0.85);
    }
    .tab {
      padding: 12px 16px;
      font-size: 0.85rem;
      color: var(--secondary);
      background: transparent;
      border: none;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      transition: color 0.2s ease, border-color 0.2s ease;
    }
    .tab:hover { color: var(--primary); }
    .tab.active {
      color: var(--accent);
      border-color: var(--accent);
    }

    .tab-panels {
      flex: 1;
      overflow-y: auto;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .tab-panel { display: none; }
    .tab-panel.active { display: block; }

    .panel-section { display: flex; flex-direction: column; gap: 12px; }
    .panel-title {
      font-size: 0.85rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--secondary);
    }
    .panel-body {
      background: var(--surface-muted);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
      font-size: 0.85rem;
      line-height: 1.6;
    }

    .panel-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
    }

    .data-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 6px 0;
      border-bottom: 1px solid rgba(48, 54, 61, 0.6);
    }
    .data-row:last-child { border-bottom: none; }
    .data-label { color: var(--secondary); font-size: 0.78rem; }
    .data-value { font-weight: 500; font-size: 0.85rem; text-align: right; }

    .list { display: flex; flex-direction: column; gap: 12px; }
    .list-item {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px 14px;
      background: var(--surface-muted);
    }
    .list-item-title { font-weight: 600; margin-bottom: 6px; }
    .muted { color: var(--secondary); font-size: 0.8rem; }
    .severity-error { color: var(--error); }
    .severity-warning { color: var(--warning); }
    .severity-info { color: var(--accent); }

    .timeline {
      position: relative;
      padding-left: 18px;
    }
    .timeline::before {
      content: "";
      position: absolute;
      left: 6px;
      top: 6px;
      bottom: 6px;
      width: 2px;
      background: rgba(48, 54, 61, 0.7);
    }
    .timeline-item {
      position: relative;
      padding: 12px 14px 12px 20px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--surface-muted);
      margin-bottom: 12px;
    }
    .timeline-item::before {
      content: "";
      position: absolute;
      left: -13px;
      top: 16px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--accent);
    }
    .timeline-time { font-size: 0.75rem; color: var(--secondary); margin-top: 4px; }

    .loading {
      display: flex;
      align-items: center;
      gap: 10px;
      color: var(--secondary);
      font-size: 0.9rem;
    }

    .hidden { display: none !important; }

    .btn {
      padding: 8px 16px;
      background: var(--accent);
      color: white;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 0.85rem;
      font-weight: 500;
      transition: opacity 0.2s;
      white-space: nowrap;
    }

    .btn:hover {
      opacity: 0.8;
    }

    .btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .btn-secondary {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--primary);
    }

    .btn-secondary:hover {
      background: var(--surface-muted);
    }

    .editable-block {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .editable-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .editable-content {
      font-size: 0.9rem;
      color: var(--primary);
    }

    .edit-button {
      background: rgba(56, 139, 253, 0.15);
      color: var(--accent);
      border: 1px solid rgba(56, 139, 253, 0.3);
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 0.75rem;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      transition: background 0.2s ease, border-color 0.2s ease;
    }

    .edit-button:hover {
      background: rgba(88, 166, 255, 0.25);
      border-color: rgba(88, 166, 255, 0.5);
    }

    .file-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .file-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 8px 10px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: rgba(13, 17, 23, 0.5);
    }

    .link-button {
      background: rgba(56, 139, 253, 0.15);
      color: var(--accent);
      border: 1px solid rgba(56, 139, 253, 0.3);
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 0.75rem;
      cursor: pointer;
    }

    .link-button:hover {
      background: rgba(88, 166, 255, 0.25);
      border-color: rgba(88, 166, 255, 0.5);
    }

    .modal {
      position: fixed;
      inset: 0;
      background: rgba(13, 17, 23, 0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease;
      z-index: 2000;
    }

    .modal.open {
      opacity: 1;
      pointer-events: auto;
    }

    .modal-dialog {
      width: min(960px, 95vw);
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      overflow: hidden;
    }

    .modal-header,
    .modal-footer {
      padding: 16px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: rgba(22, 27, 34, 0.9);
      border-bottom: 1px solid var(--border);
    }

    .modal-footer {
      border-top: 1px solid var(--border);
      border-bottom: none;
    }

    .modal-title {
      font-size: 1rem;
      font-weight: 600;
    }

    .modal-close {
      background: none;
      border: none;
      color: var(--secondary);
      font-size: 1.2rem;
      cursor: pointer;
      padding: 4px 8px;
    }

    .modal-close:hover {
      color: var(--accent);
    }

    .modal-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      background: var(--surface);
    }

    .editor-wrapper {
      position: relative;
      flex: 1;
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      background: #272822;
    }

    #modal-editor {
      width: 100%;
      height: 100%;
      font-size: 14px;
    }

    .modal-footer .editor-status {
      margin-left: 0;
    }

    .editor-status {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.8rem;
      color: var(--secondary);
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--secondary);
    }

    .status-dot.modified {
      background: var(--warning);
      animation: pulse 2s ease-in-out infinite;
    }

    .status-dot.saved {
      background: var(--success);
    }

    .status-dot.loading {
      background: var(--accent);
      animation: pulse 1s ease-in-out infinite;
    }

    @media (max-width: 1100px) {
      .content { grid-template-columns: 1fr; }
      .sidebar { max-height: 320px; }
    }
  </style>
</head>
<body>
  <div class="layout">
    <header class="header">
      <div>
        <h1>Autonomous Development Loop</h1>
        <p class="subtitle">Real-time monitoring and drill-down insights</p>
      </div>
      <div class="status">
        <span class="status-indicator connecting" id="health-indicator"></span>
        <span id="health-text">Connecting…</span>
      </div>
    </header>

    <section class="metrics">
      <div class="metric-card">
        <span class="metric-label">Success Rate</span>
        <span id="metric-success" class="metric-value">--%</span>
        <span class="metric-sub">Completed vs total issues</span>
      </div>
      <div class="metric-card">
        <span class="metric-label">Total Issues</span>
        <span id="metric-total" class="metric-value">--</span>
        <span class="metric-sub">Processed since startup</span>
      </div>
      <div class="metric-card">
        <span class="metric-label">Average Duration</span>
        <span id="metric-duration" class="metric-value">--</span>
        <span class="metric-sub">Ready → Done (seconds)</span>
      </div>
      <div class="metric-card">
        <span class="metric-label">Total Cost</span>
        <span id="metric-cost" class="metric-value">$0.00</span>
        <span class="metric-sub">External API usage (estimated)</span>
      </div>
    </section>

    <div class="content">
      <aside class="sidebar">
        <div class="section-title">Issue Queue</div>
        <div id="issue-empty" class="detail-placeholder">No issues yet. Queue will populate once the orchestrator picks up work.</div>
        <div id="issue-list" class="issue-list"></div>
      </aside>

      <main class="detail">
        <div id="detail-placeholder" class="detail-placeholder">
          Select an issue from the queue to inspect plan, code, validation, and PR data.
        </div>

        <div id="detail-container" class="detail-container hidden">
          <div class="detail-header">
            <div>
              <div id="detail-title" class="detail-title"></div>
              <div id="detail-meta" class="detail-meta"></div>
            </div>
            <div class="detail-state">
              <div style="display: flex; gap: 8px; margin-bottom: 8px;">
                <button id="retry-btn" class="btn btn-secondary" style="font-size: 0.75rem; padding: 6px 12px;" disabled>Retry</button>
                <button id="unblock-btn" class="btn btn-secondary" style="font-size: 0.75rem; padding: 6px 12px;" disabled>Unblock</button>
              </div>
              <span id="detail-state" class="badge"></span>
              <span id="detail-updated" class="detail-updated"></span>
            </div>
          </div>

          <div class="tabs" id="tabs">
            <button class="tab active" data-tab="overview">Overview</button>
            <button class="tab" data-tab="plan">Plan</button>
            <button class="tab" data-tab="code">Code</button>
            <button class="tab" data-tab="validation">Validation</button>
            <button class="tab" data-tab="pr">PR</button>
            <button class="tab" data-tab="timeline">Timeline</button>
            <button class="tab" data-tab="findings">Findings</button>
          </div>

          <div class="tab-panels">
            <div class="tab-panel active" id="tab-overview">
              <div class="panel-section">
                <div class="panel-title">Summary</div>
                <div id="overview-summary" class="panel-body"></div>
              </div>
              <div class="panel-section">
                <div class="panel-title">Stage Progression</div>
                <div id="overview-progress" class="panel-body"></div>
              </div>
            </div>

            <div class="tab-panel" id="tab-plan">
              <div class="panel-section">
                <div class="panel-title">Implementation Plan</div>
                <div id="plan-overview" class="panel-body"></div>
              </div>
              <div class="panel-section">
                <div class="panel-title">Scope</div>
                <div id="plan-files" class="panel-body"></div>
              </div>
            </div>

            <div class="tab-panel" id="tab-code">
              <div class="panel-section">
                <div class="panel-title">Code Generation Summary</div>
                <div id="code-summary" class="panel-body"></div>
              </div>
              <div class="panel-section">
                <div class="panel-title">Generated Files</div>
                <div id="code-files" class="panel-body"></div>
              </div>
              <div class="panel-section">
                <div class="panel-title">Notes</div>
                <div id="code-notes" class="panel-body"></div>
              </div>
            </div>

            <div class="tab-panel" id="tab-validation">
              <div class="panel-section">
                <div class="panel-title">Verify Stage</div>
                <div id="validation-verify" class="panel-body"></div>
              </div>
              <div class="panel-section">
                <div class="panel-title">Review Stage</div>
                <div id="validation-review" class="panel-body"></div>
              </div>
            </div>

            <div class="tab-panel" id="tab-pr">
              <div class="panel-section">
                <div class="panel-title">Pull Request</div>
                <div id="pr-info" class="panel-body"></div>
              </div>
            </div>

            <div class="tab-panel" id="tab-timeline">
              <div class="panel-section">
                <div class="panel-title">Stage Timeline</div>
                <div id="timeline-list" class="timeline"></div>
              </div>
            </div>

            <div class="tab-panel" id="tab-findings">
              <div class="panel-section">
                <div class="panel-title">Validation Findings</div>
                <div id="findings-list" class="list"></div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  </div>

  <script>
    (() => {
      const state = {
        issues: [],
        metrics: null,
        health: "connecting",
        selectedIssueId: null,
        issueDetails: new Map(),
        reconnectTimer: null,
      };

      const METADATA_FIELDS = [
        {
          field: "plan",
          label: "Plan Text",
          mode: "markdown",
          getValue: (entry) => entry?.plan?.plan ?? entry?.issue?.metadata?.plan ?? "",
          setValue: (entry, value) => {
            entry.plan = entry.plan || {};
            entry.plan.plan = value;
            if (entry.issue?.metadata) {
              entry.issue.metadata.plan = value;
            }
          }
        },
        {
          field: "prTitle",
          label: "PR Title",
          mode: "text",
          getValue: (entry) => entry?.pr?.title ?? entry?.issue?.metadata?.prTitle ?? "",
          setValue: (entry, value) => {
            entry.pr = entry.pr || {};
            entry.pr.title = value;
            if (entry.issue?.metadata) {
              entry.issue.metadata.prTitle = value;
            }
          }
        },
        {
          field: "prBody",
          label: "PR Body",
          mode: "markdown",
          getValue: (entry) => entry?.pr?.body ?? entry?.issue?.metadata?.prBody ?? "",
          setValue: (entry, value) => {
            entry.pr = entry.pr || {};
            entry.pr.body = value;
            if (entry.issue?.metadata) {
              entry.issue.metadata.prBody = value;
            }
          }
        },
        {
          field: "codeGenerationSummary",
          label: "Codegen Summary",
          mode: "markdown",
          getValue: (entry) => entry?.code?.codeGenerationSummary ?? entry?.issue?.metadata?.codeGenerationSummary ?? "",
          setValue: (entry, value) => {
            entry.code = entry.code || {};
            entry.code.codeGenerationSummary = value;
            if (entry.issue?.metadata) {
              entry.issue.metadata.codeGenerationSummary = value;
            }
          }
        }
      ];

      function getMetadataFieldConfig(field) {
        return METADATA_FIELDS.find(cfg => cfg.field === field);
      }

      const els = {
        healthIndicator: document.getElementById("health-indicator"),
        healthText: document.getElementById("health-text"),
        metricSuccess: document.getElementById("metric-success"),
        metricTotal: document.getElementById("metric-total"),
        metricDuration: document.getElementById("metric-duration"),
        metricCost: document.getElementById("metric-cost"),
        issueList: document.getElementById("issue-list"),
        issueEmpty: document.getElementById("issue-empty"),
        detailPlaceholder: document.getElementById("detail-placeholder"),
        detailContainer: document.getElementById("detail-container"),
        detailTitle: document.getElementById("detail-title"),
        detailMeta: document.getElementById("detail-meta"),
        detailState: document.getElementById("detail-state"),
        detailUpdated: document.getElementById("detail-updated"),
        overviewSummary: document.getElementById("overview-summary"),
        overviewProgress: document.getElementById("overview-progress"),
        planOverview: document.getElementById("plan-overview"),
        planFiles: document.getElementById("plan-files"),
        codeSummary: document.getElementById("code-summary"),
        codeFiles: document.getElementById("code-files"),
        codeNotes: document.getElementById("code-notes"),
        validationVerify: document.getElementById("validation-verify"),
        validationReview: document.getElementById("validation-review"),
        prInfo: document.getElementById("pr-info"),
        timelineList: document.getElementById("timeline-list"),
        findingsList: document.getElementById("findings-list"),
        tabs: Array.from(document.querySelectorAll(".tab")),
        tabPanels: Array.from(document.querySelectorAll(".tab-panel")),
      };

      function formatPercentage(value) {
        if (value === null || value === undefined) return "--%";
        return (value * 100).toFixed(0) + "%";
      }

      function formatDuration(seconds) {
        if (!seconds || seconds <= 0) return "—";
        if (seconds < 60) return seconds + "s";
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return minutes + "m";
        const hours = Math.floor(minutes / 60);
        return hours + "h";
      }

      function formatDate(ts) {
        if (!ts) return "Unknown";
        return new Date(ts).toLocaleString();
      }

      function formatAgo(ts) {
        if (!ts) return "Unknown";
        const now = Date.now();
        const then = new Date(ts).getTime();
        const seconds = Math.floor((now - then) / 1000);
        if (seconds < 60) return seconds + "s ago";
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return minutes + "m ago";
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return hours + "h ago";
        const days = Math.floor(hours / 24);
        return days + "d ago";
      }

      function updateHealth(status) {
        state.health = status;
        els.healthIndicator.className = "status-indicator " + status;
        const label = status === "connecting" ? "Connecting…" : status.charAt(0).toUpperCase() + status.slice(1);
        els.healthText.textContent = label;
      }

      function renderMetrics(metrics) {
        if (!metrics) return;
        els.metricSuccess.textContent = formatPercentage(metrics.successRate || 0);
        els.metricTotal.textContent = metrics.totalIssues ?? "--";
        els.metricDuration.textContent = formatDuration(metrics.avgDuration);
        els.metricCost.textContent = "$" + Number(metrics.totalCost || 0).toFixed(2);
      }

      function sortIssues(issues) {
        return [...issues].sort((a, b) => {
          const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime();
          const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime();
          return bTime - aTime;
        });
      }

      function renderIssueList() {
        if (state.issues.length === 0) {
          els.issueEmpty.classList.remove("hidden");
          els.issueList.innerHTML = "";
          return;
        }

        els.issueEmpty.classList.add("hidden");
        els.issueList.innerHTML = state.issues.map(issue => {
          const activeClass = issue.id === state.selectedIssueId ? "active" : "";
          return \`
            <button class="issue-card \${activeClass}" data-id="\${issue.id}">
              <div class="issue-title">#\${issue.id} · \${issue.title || "Untitled issue"}</div>
              <div class="issue-meta">
                <span class="badge \${issue.state}">\${issue.state.toUpperCase()}</span>
                <span>Priority \${issue.priority ?? "-"}</span>
                <span>Attempts \${issue.metadata?.attempts ?? 0}/\${issue.metadata?.maxAttempts ?? 3}</span>
              </div>
              <div class="issue-meta">
                <span>Updated \${formatAgo(issue.updatedAt)}</span>
                <span>Created \${formatDate(issue.createdAt)}</span>
              </div>
            </button>
          \`;
        }).join("");
      }

      function setActiveTab(name) {
        els.tabs.forEach(tab => tab.classList.toggle("active", tab.dataset.tab === name));
        els.tabPanels.forEach(panel => panel.classList.toggle("active", panel.id === "tab-" + name));
      }

      function setDetailLoading() {
        els.detailPlaceholder.classList.add("hidden");
        els.detailContainer.classList.remove("hidden");
        const loadingHtml = '<div class="loading">Loading issue details…</div>';
        els.overviewSummary.innerHTML = loadingHtml;
        els.overviewProgress.innerHTML = "";
        els.planOverview.innerHTML = "";
        els.planFiles.innerHTML = "";
        els.codeFiles.innerHTML = "";
        els.codeNotes.innerHTML = "";
        els.validationVerify.innerHTML = "";
        els.validationReview.innerHTML = "";
        els.prInfo.innerHTML = "";
        els.timelineList.innerHTML = "";
        els.findingsList.innerHTML = "";
      }

      function renderDetail() {
        const id = state.selectedIssueId;
        if (!id) {
          els.detailContainer.classList.add("hidden");
          els.detailPlaceholder.classList.remove("hidden");
          return;
        }

        const data = state.issueDetails.get(id);
        if (!data || data.loading) {
          setDetailLoading();
          return;
        }

        const { issue, plan, code, validation, pr, timeline, findings } = data;

        els.detailTitle.innerHTML = \`#\${issue.id} · \${issue.title}\`;
        els.detailState.textContent = issue.state.toUpperCase();
        els.detailState.className = "badge " + issue.state;
        els.detailUpdated.textContent = "Updated " + formatAgo(issue.updatedAt);

        const attempts = \`\${issue.metadata?.attempts ?? 0}/\${issue.metadata?.maxAttempts ?? 3} attempts\`;
        const complexity = issue.metadata?.complexity ? \`Complexity \${issue.metadata.complexity}/10\` : "Complexity n/a";
        const coverage = issue.metadata?.coverage ? \`\${issue.metadata.coverage}% coverage\` : "Coverage n/a";
        els.detailMeta.innerHTML = [
          attempts,
          complexity,
          coverage,
          \`Created \${formatDate(issue.createdAt)}\`
        ].map(item => \`<span>\${item}</span>\`).join("");

        const body = issue.body ? issue.body.replace(/\\n/g, "<br>") : "No description provided.";
        els.overviewSummary.innerHTML = \`
          <div class="panel-body">\${body}</div>
        \`;

        const stages = ["ready", "plan", "implement", "verify", "review", "integrate", "done"];
        const progressHtml = stages.map(stage => {
          const active = stage === issue.state;
          const completed = stage === "done"
            ? issue.state === "done"
            : stages.indexOf(stage) <= stages.indexOf(issue.state);
          return \`<span class="badge \${stage} \${active ? "active" : ""}" style="opacity:\${completed ? 1 : 0.45};">\${stage.toUpperCase()}</span>\`;
        }).join(" ");
        els.overviewProgress.innerHTML = \`
          <div class="panel-body" style="display:flex;flex-wrap:wrap;gap:10px;">
            \${progressHtml}
          </div>
        \`;

        renderPlanContent(plan);
        renderCodeContent(code);
        renderPRContent(pr);
        populateFileSelector(code?.files ?? []);
        updateActionButtons(issue);

        if (validation) {
          const verifyPassed = validation.verify?.passed;
          const verifyFindings = validation.verify?.findings || [];
          els.validationVerify.innerHTML = \`
            <div class="panel-body">
              <div>Status: <strong class="\${verifyPassed ? "severity-info" : "severity-error"}">\${verifyPassed ? "PASS" : "FAIL"}</strong></div>
              <div style="margin-top:12px;">
                <div class="panel-title">Findings</div>
                <ul>\${verifyFindings.length ? verifyFindings.map(f => \`<li><strong>\${f.severity.toUpperCase()}:</strong> \${f.message}</li>\`).join("") : "<li>No findings.</li>"}</ul>
              </div>
            </div>
          \`;

          const reviewPassed = validation.review?.passed;
          const reviewFindings = validation.review?.findings || [];
          els.validationReview.innerHTML = \`
            <div class="panel-body">
              <div>Status: <strong class="\${reviewPassed ? "severity-info" : "severity-error"}">\${reviewPassed ? "PASS" : "FAIL"}</strong></div>
              <div style="margin-top:12px;">
                <div class="panel-title">Findings</div>
                <ul>\${reviewFindings.length ? reviewFindings.map(f => \`<li><strong>\${f.severity.toUpperCase()}:</strong> \${f.message}</li>\`).join("") : "<li>No findings.</li>"}</ul>
              </div>
            </div>
          \`;
        }

        if (timeline?.timeline?.length) {
          els.timelineList.innerHTML = timeline.timeline.map(item => \`
            <div class="timeline-item">
              <div class="list-item-title">\${item.state.toUpperCase()}</div>
              <div class="timeline-time">\${formatDate(item.timestamp)} · \${item.ago}</div>
            </div>
          \`).join("");
        } else {
          els.timelineList.innerHTML = '<div class="muted">Timeline unavailable.</div>';
        }

        if (findings?.findings?.length) {
          els.findingsList.innerHTML = findings.findings.map(f => {
            const severityClass = f.severity === "error" ? "severity-error" :
              f.severity === "warning" ? "severity-warning" : "severity-info";
            return \`
              <div class="list-item">
                <div class="list-item-title \${severityClass}">\${f.severity.toUpperCase()}</div>
                <div>\${f.message}</div>
                <div class="muted">
                  \${f.file ? 'File: ' + f.file + ' · ' : ""}\${f.selector ? 'Selector: ' + f.selector : ""}
                </div>
              </div>
            \`;
          }).join("");
        } else {
          els.findingsList.innerHTML = '<div class="muted">No findings recorded.</div>';
        }
      }

      async function fetchJSON(path) {
        const res = await fetch(path);
        if (!res.ok) {
          throw new Error(\`Request failed (\${res.status})\`);
        }
        return res.json();
      }

      async function loadIssueDetails(id) {
        state.issueDetails.set(id, { loading: true });
        setDetailLoading();
        try {
          const [issue, plan, code, validation, pr, timeline, findings] = await Promise.all([
            fetchJSON(\`/api/issues/\${id}\`),
            fetchJSON(\`/api/issues/\${id}/plan\`),
            fetchJSON(\`/api/issues/\${id}/code\`),
            fetchJSON(\`/api/issues/\${id}/validation\`),
            fetchJSON(\`/api/issues/\${id}/pr\`),
            fetchJSON(\`/api/issues/\${id}/timeline\`),
            fetchJSON(\`/api/issues/\${id}/findings\`)
          ]);
          state.issueDetails.set(id, { issue, plan, code, validation, pr, timeline, findings, loading: false });
          renderDetail();
        } catch (error) {
          console.error("Failed to load issue detail", error);
          els.overviewSummary.innerHTML = '<div class="muted">Failed to load issue detail.</div>';
        }
      }

      function selectIssue(id) {
        if (state.selectedIssueId === id) return;
        if (isModified && !confirm('You have unsaved changes. Switch issues and discard them?')) {
          return;
        }
        resetEditor();
        state.selectedIssueId = id;
        renderIssueList();
        setActiveTab("overview");
        loadIssueDetails(id);
      }

      function handleInit(data) {
        if (data.queue) {
          state.issues = sortIssues(data.queue);
          renderIssueList();
          if (!state.selectedIssueId && state.issues.length > 0) {
            selectIssue(state.issues[0].id);
          }
        }
        if (data.metrics) {
          state.metrics = data.metrics;
          renderMetrics(data.metrics);
        }
        if (data.health) {
          updateHealth(data.health);
        }
      }

      function handleIssueProgress(message) {
        const { issue } = message.data;
        const idx = state.issues.findIndex(i => i.id === issue.id);
        if (idx >= 0) {
          state.issues[idx] = issue;
        } else {
          state.issues.push(issue);
        }
        state.issues = sortIssues(state.issues);
        renderIssueList();
        if (state.selectedIssueId === issue.id) {
          state.issueDetails.delete(issue.id);
          loadIssueDetails(issue.id);
        }
      }

      function handleMetricsUpdate(message) {
        if (message.data.metrics) {
          state.metrics = message.data.metrics;
          renderMetrics(message.data.metrics);
        }
        if (message.data.health) {
          updateHealth(message.data.health);
        }
        if (message.data.queue) {
          state.issues = sortIssues(message.data.queue);
          renderIssueList();
        }
      }

      function connectWebSocket() {
        const protocol = window.location.protocol === "https:" ? "wss://" : "ws://";
        const ws = new WebSocket(protocol + window.location.host + "/ws");

        ws.addEventListener("open", () => {
          updateHealth("healthy");
          if (state.reconnectTimer) {
            clearTimeout(state.reconnectTimer);
            state.reconnectTimer = null;
          }
        });

        ws.addEventListener("message", event => {
          try {
            const message = JSON.parse(event.data);
            if (message.type === "init") {
              handleInit(message.data);
            }
            if (message.type === "issue:progress") {
              handleIssueProgress(message);
            }
            if (message.type === "metrics:update") {
              handleMetricsUpdate(message);
            }
          } catch (error) {
            console.error("Failed to process WebSocket message", error);
          }
        });

        ws.addEventListener("close", () => {
          updateHealth("degraded");
          state.reconnectTimer = setTimeout(connectWebSocket, 3000);
        });

        ws.addEventListener("error", () => {
          ws.close();
        });
      }

      async function pollFallback() {
        try {
          const [issues, metrics, status] = await Promise.all([
            fetchJSON("/api/issues"),
            fetchJSON("/api/metrics"),
            fetchJSON("/api/status")
          ]);
          state.issues = sortIssues(issues);
          renderIssueList();
          renderMetrics(metrics);
          updateHealth(status.health);
          if (!state.selectedIssueId && state.issues.length > 0) {
            selectIssue(state.issues[0].id);
          }
        } catch (error) {
          console.warn("Polling failed", error);
          updateHealth("degraded");
        } finally {
          setTimeout(pollFallback, 15000);
        }
      }

      // ============ File Editor Functions ============

      function setEditorStatus(status, text) {
        const dot = document.getElementById('editor-status-dot');
        const statusText = document.getElementById('editor-status-text');
        if (dot) dot.className = \`status-dot \${status}\`;
        if (statusText) statusText.textContent = text;
      }

      function initEditor() {
        if (!window.ace) {
          console.warn('Ace Editor not loaded');
          return null;
        }

        try {
          editor = ace.edit("file-editor");
          editor.setTheme("ace/theme/monokai");
          editor.session.setMode("ace/mode/typescript");
          editor.setOptions({
            enableBasicAutocompletion: true,
            enableLiveAutocompletion: true,
            fontSize: "14px",
            showPrintMargin: false,
            highlightActiveLine: true,
            showGutter: true,
          });

          // Track changes
          editor.on('change', () => {
            if (currentSelection && editor.getValue() !== originalContent) {
              setEditorStatus('modified', 'Modified');
              isModified = true;
              const saveBtn = document.getElementById('save-btn');
              const revertBtn = document.getElementById('revert-btn');
              if (saveBtn) saveBtn.disabled = false;
              if (revertBtn) revertBtn.disabled = false;
            } else {
              setEditorStatus('saved', getSelectionLabel(currentSelection));
              isModified = false;
              const saveBtn = document.getElementById('save-btn');
              const revertBtn = document.getElementById('revert-btn');
              if (saveBtn) saveBtn.disabled = true;
              if (revertBtn) revertBtn.disabled = true;
            }
          });

          // Add Ctrl+S / Cmd+S keyboard shortcut
          editor.commands.addCommand({
            name: 'save',
            bindKey: { win: 'Ctrl-S', mac: 'Command-S' },
            exec: () => {
              saveSelection();
              return false; // Prevent default browser save
            }
          });

          console.log('Ace Editor initialized');
          return editor;
        } catch (error) {
          console.error('Failed to initialize Ace Editor:', error);
          return null;
        }
      }

      function resetEditor() {
        if (!editor) return;
        currentSelection = null;
        originalContent = "";
        isModified = false;
        editor.setValue("", -1);
        editor.session.setMode("ace/mode/text");
        setEditorStatus('', 'No selection');
        const select = document.getElementById('file-select');
        if (select) select.value = "";
        const saveBtn = document.getElementById('save-btn');
        const revertBtn = document.getElementById('revert-btn');
        if (saveBtn) saveBtn.disabled = true;
        if (revertBtn) revertBtn.disabled = true;
      }

      function getMetadataValue(entry, field) {
        const config = getMetadataFieldConfig(field);
        return config ? config.getValue(entry) : "";
      }

      function updateMetadataInEntry(entry, field, value) {
        const config = getMetadataFieldConfig(field);
        if (config) {
          config.setValue(entry, value);
        }
      }

      function renderPlanContent(planData) {
        const planHtml = (planData?.plan || "").replace(/\\n/g, "<br>") || "No plan captured.";
        els.planOverview.innerHTML = \`<div class="panel-body">\${planHtml}</div>\`;

        const filesCreate = planData?.filesToCreate?.map(f => \`<li>\${f}</li>\`).join("") || "<li>No files listed</li>";
        const filesModify = planData?.filesToModify?.map(f => \`<li>\${f}</li>\`).join("") || "<li>No files listed</li>";
        const acceptance = planData?.acceptanceCriteria?.map(c => \`<li>\${c}</li>\`).join("") || "<li>No acceptance criteria</li>";
        els.planFiles.innerHTML = \`
          <div class="panel-body">
            <div class="panel-section">
              <div class="panel-title">Files to Create</div>
              <ul>\${filesCreate}</ul>
            </div>
            <div class="panel-section">
              <div class="panel-title">Files to Modify</div>
              <ul>\${filesModify}</ul>
            </div>
            <div class="panel-section">
              <div class="panel-title">Acceptance Criteria</div>
              <ul>\${acceptance}</ul>
            </div>
          </div>
        \`;
      }

      function renderCodeContent(codeData) {
        const generated = codeData?.files?.map(f => \`<li>\${f}</li>\`).join("") || "<li>No files recorded</li>";
        els.codeFiles.innerHTML = \`
          <div class="panel-body">
            <div style="margin-bottom:12px;">Generator: <strong>\${codeData?.generator || "unknown"}</strong></div>
            <ul>\${generated}</ul>
          </div>
        \`;

        const notes = codeData?.codeGenerationNotes?.map(n => \`<li>\${n}</li>\`).join("") || "<li>No additional notes</li>";
        els.codeNotes.innerHTML = \`
          <div class="panel-body">
            <div class="panel-section">
              <div class="panel-title">Summary</div>
              <div>\${codeData?.codeGenerationSummary || "No summary provided."}</div>
            </div>
            <div class="panel-section">
              <div class="panel-title">Notes</div>
              <ul>\${notes}</ul>
            </div>
          </div>
        \`;
      }

      function renderPRContent(prData) {
        els.prInfo.innerHTML = \`
          <div>
            <div class="data-row"><span class="data-label">Title</span><span class="data-value">\${prData?.title || "n/a"}</span></div>
            <div class="data-row"><span class="data-label">Number</span><span class="data-value">\${prData?.number || "n/a"}</span></div>
            <div class="data-row"><span class="data-label">URL</span><span class="data-value">\${prData?.url ? '<a href="' + prData.url + '" target="_blank">Open PR</a>' : "n/a"}</span></div>
            <div class="data-row"><span class="data-label">Risk Score</span><span class="data-value">\${prData?.riskScore ?? "n/a"}</span></div>
            <div class="data-row"><span class="data-label">Auto Merge</span><span class="data-value">\${prData?.autoMerged ? "Merged" : "Not merged"}</span></div>
            <div class="panel-section" style="margin-top:12px;">
              <div class="panel-title">Body</div>
              <div class="panel-body">\${(prData?.body || "No PR body provided").replace(/\\n/g, "<br>")}</div>
            </div>
          </div>
        \`;
      }

      function populateFileSelector(files) {
        const select = document.getElementById('file-select');
        if (!select) return;

        const currentValue = select.value;

        // Clear existing options
        while (select.firstChild) {
          select.removeChild(select.firstChild);
        }

        const defaultOption = document.createElement('option');
        defaultOption.value = "";
        defaultOption.textContent = "-- Select a file or metadata field --";
        select.appendChild(defaultOption);

        // Metadata group
        const metadataGroup = document.createElement('optgroup');
        metadataGroup.label = "Metadata (editable)";
        METADATA_FIELDS.forEach(cfg => {
          const option = document.createElement('option');
          option.value = \`meta:\${cfg.field}\`;
          option.textContent = cfg.label;
          metadataGroup.appendChild(option);
        });
        select.appendChild(metadataGroup);

        // Files group
        if (files && files.length > 0) {
          const fileGroup = document.createElement('optgroup');
          fileGroup.label = "Generated Files";
          files.forEach(file => {
            const option = document.createElement('option');
            option.value = \`file:\${file}\`;
            option.textContent = file;
            fileGroup.appendChild(option);
          });
          select.appendChild(fileGroup);
        }

        // Restore selection if still valid
        if (currentValue && Array.from(select.options).some(opt => opt.value === currentValue)) {
          select.value = currentValue;
        } else {
          select.value = "";
        }
      }

      async function loadSelection(value) {
        if (!editor) {
          console.error('Editor not initialized');
          return;
        }

        if (isModified && !confirm('You have unsaved changes. Continue?')) {
          const select = document.getElementById('file-select');
          if (select && currentSelection) {
            select.value = currentSelection.type === 'metadata'
              ? \`meta:\${currentSelection.field}\`
              : \`file:\${currentSelection.path}\`;
          }
          return;
        }

        if (!value) {
          resetEditor();
          return;
        }

        try {
          setEditorStatus('loading', 'Loading...');
          const saveBtn = document.getElementById('save-btn');
          const revertBtn = document.getElementById('revert-btn');
          if (saveBtn) saveBtn.disabled = true;
          if (revertBtn) revertBtn.disabled = true;

          if (value.startsWith('meta:')) {
            const field = value.substring(5);
            const entry = state.issueDetails.get(state.selectedIssueId);
            const config = getMetadataFieldConfig(field);

            if (!entry || !config) {
              throw new Error('Metadata field unavailable');
            }

            const content = config.getValue(entry) ?? "";
            const mode = config.mode === "text" ? "text" : (config.mode || "text");

            editor.setValue(content, -1);
            editor.session.setMode(\`ace/mode/\${mode}\`);

            currentSelection = {
              type: "metadata",
              field,
              label: config.label,
              mode
            };
            originalContent = content;
            isModified = false;
            setEditorStatus('saved', \`Loaded metadata: \${config.label}\`);
            return;
          }

          // File selection
          if (!value.startsWith('file:')) {
            throw new Error('Invalid file selection');
          }

          const filePath = value.substring(5);
          const response = await fetch(\`/api/files/\${encodeURIComponent(filePath)}\`);

          if (!response.ok) {
            throw new Error(\`Failed to load file: \${response.statusText}\`);
          }

          const data = await response.json();

          currentSelection = {
            type: "file",
            path: data.path,
            label: data.path,
            mode: data.mode
          };
          originalContent = data.content ?? "";

          editor.setValue(data.content ?? "", -1);
          editor.session.setMode(\`ace/mode/\${data.mode || "text"}\`);

        setEditorStatus('saved', \`Loaded file: \${data.path}\`);
        isModified = false;
      } catch (error) {
        console.error('Error loading selection:', error);
        const message = error instanceof Error ? error.message : String(error);
        setEditorStatus('modified', \`Error loading: \${message}\`);
      }
      }

      async function saveSelection() {
        if (!editor) return;
        if (!currentSelection || !isModified) return;

        try {
          const content = editor.getValue();

          // Show confirmation for metadata edits that trigger automatic actions
          if (currentSelection.type === "metadata") {
            const field = currentSelection.field;
            let confirmMessage = \`Save changes to \${currentSelection.label}?\`;

            if (field === "plan") {
              confirmMessage = \`Save plan changes?\n\nThis will automatically retry the issue from the PLAN stage.\`;
            } else if (field === "prTitle" || field === "prBody") {
              confirmMessage = \`Save PR changes?\n\nThis will automatically update the pull request on GitHub.\`;
            } else if (field === "codeGenerationSummary") {
              confirmMessage = \`Save code generation summary?\n\nThis will automatically retry the issue from the IMPLEMENT stage.\`;
            }

            if (!confirm(confirmMessage)) {
              return;
            }
          }

          setEditorStatus('loading', 'Saving...');

          const saveBtn = document.getElementById('save-btn');
          const revertBtn = document.getElementById('revert-btn');
          if (saveBtn) saveBtn.disabled = true;
          if (revertBtn) revertBtn.disabled = true;

          if (currentSelection.type === "file") {
            const response = await fetch(\`/api/files/\${encodeURIComponent(currentSelection.path)}\`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ content }),
            });

            if (!response.ok) {
              throw new Error(\`Save failed: \${response.statusText}\`);
            }

            const result = await response.json();
            originalContent = content;
            isModified = false;

            // Show file save result
            let message = \`Saved file (\${result.size} bytes)\`;

            // Check if file edit triggered issue revalidation
            if (result.action) {
              if (result.action.success) {
                message += \`\\nRevalidation triggered for issue #\${result.action.issueId}\`;
              } else {
                message += \`\\nRevalidation failed: \${result.action.message}\`;
              }
            }

            setEditorStatus('saved', message);
            setTimeout(() => setEditorStatus('saved', getSelectionLabel(currentSelection)), 3000);

            // Refresh issue if revalidation was triggered
            if (result.action?.issueId === state.selectedIssueId) {
              setTimeout(() => loadIssueDetails(state.selectedIssueId), 1000);
            }
            return;
        }

        // Metadata save
        const issueId = state.selectedIssueId;
        if (!issueId) {
            throw new Error('No issue selected');
          }
          const field = currentSelection.field;
          const response = await fetch(\`/api/issues/\${issueId}/metadata\`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ field, value: content }),
          });

          if (!response.ok) {
            throw new Error(\`Save failed: \${response.statusText}\`);
          }

          const result = await response.json();
          const entry = state.issueDetails.get(issueId);
          if (entry) {
            updateMetadataInEntry(entry, field, content);

            // Refresh dependent panels
            if (field === "plan") {
              renderPlanContent(entry.plan);
            } else if (field === "prTitle" || field === "prBody") {
              renderPRContent(entry.pr);
            } else if (field === "codeGenerationSummary") {
              renderCodeContent(entry.code);
            }
          }

          originalContent = content;
          isModified = false;

          // Build success message including any automatic actions
          let message = \`Saved metadata: \${currentSelection.label}\`;

          if (result.actions && result.actions.length > 0) {
            for (const action of result.actions) {
              if (action.type === "retry" && action.success) {
                message += \`\\nIssue retry initiated (stage: \${action.state})\`;
              } else if (action.type === "prUpdate" && action.success) {
                message += \`\\nPull request updated on GitHub\`;
              } else if (!action.success) {
                message += \`\\n\${action.type} failed: \${action.message}\`;
              }
            }
          }

          setEditorStatus('saved', message);
          setTimeout(() => setEditorStatus('saved', getSelectionLabel(currentSelection)), 3000);

          // Refresh issue details to show updated state
          setTimeout(() => loadIssueDetails(issueId), 1000);
        } catch (error) {
          console.error('Error saving selection:', error);
          const message = error instanceof Error ? error.message : String(error);
          setEditorStatus('modified', \`Error saving: \${message}\`);
        }
      }

      function revertSelection() {
        if (!editor) return;
        if (!currentSelection) return;
        if (originalContent === null || originalContent === undefined) return;

        if (confirm('Revert all changes to last saved version?')) {
          editor.setValue(originalContent, -1);
          isModified = false;
          setEditorStatus('saved', getSelectionLabel(currentSelection));
          const saveBtn = document.getElementById('save-btn');
          const revertBtn = document.getElementById('revert-btn');
          if (saveBtn) saveBtn.disabled = true;
          if (revertBtn) revertBtn.disabled = true;
        }
      }

      function getSelectionLabel(selection) {
        if (!selection) return "";
        return selection.label || selection.path || "";
      }

      // ============ End File Editor Functions ============

      // ============ Issue Action Functions ============

      async function retryIssue() {
        const issueId = state.selectedIssueId;
        if (!issueId) return;

        const issue = state.issues.find(i => i.id === issueId);
        if (!issue) return;

        if (!confirm(\`Retry issue #\${issueId}? This will reset attempts and move it back to 'ready' state.\`)) {
          return;
        }

        try {
          const retryBtn = document.getElementById('retry-btn');
          if (retryBtn) {
            retryBtn.disabled = true;
            retryBtn.textContent = 'Retrying...';
          }

          const response = await fetch(\`/api/issues/\${issueId}/retry\`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ resetToStage: 'ready' })
          });

          if (!response.ok) {
            throw new Error(\`Retry failed: \${response.statusText}\`);
          }

          const result = await response.json();
          alert(\`Issue #\${issueId} retry initiated: \${result.message}\`);

          // Refresh issue details
          await loadIssueDetails(issueId);
        } catch (error) {
          console.error('Error retrying issue:', error);
          alert(\`Failed to retry issue: \${error.message}\`);
        } finally {
          const retryBtn = document.getElementById('retry-btn');
          if (retryBtn) {
            retryBtn.textContent = 'Retry';
          }
        }
      }

      async function unblockIssue() {
        const issueId = state.selectedIssueId;
        if (!issueId) return;

        const issue = state.issues.find(i => i.id === issueId);
        if (!issue) return;

        if (!confirm(\`Unblock issue #\${issueId}? This will reset attempts and move it to 'ready' state.\`)) {
          return;
        }

        try {
          const unblockBtn = document.getElementById('unblock-btn');
          if (unblockBtn) {
            unblockBtn.disabled = true;
            unblockBtn.textContent = 'Unblocking...';
          }

          const response = await fetch(\`/api/issues/\${issueId}/unblock\`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ resetToStage: 'ready' })
          });

          if (!response.ok) {
            throw new Error(\`Unblock failed: \${response.statusText}\`);
          }

          const result = await response.json();
          alert(\`Issue #\${issueId} unblocked: \${result.message}\`);

          // Refresh issue details
          await loadIssueDetails(issueId);
        } catch (error) {
          console.error('Error unblocking issue:', error);
          alert(\`Failed to unblock issue: \${error.message}\`);
        } finally {
          const unblockBtn = document.getElementById('unblock-btn');
          if (unblockBtn) {
            unblockBtn.textContent = 'Unblock';
          }
        }
      }

      function updateActionButtons(issue) {
        const retryBtn = document.getElementById('retry-btn');
        const unblockBtn = document.getElementById('unblock-btn');

        if (!retryBtn || !unblockBtn || !issue) return;

        // Enable retry for failed/blocked issues
        if (issue.state === 'failed' || issue.state === 'blocked') {
          retryBtn.disabled = false;
        } else {
          retryBtn.disabled = true;
        }

        // Enable unblock for blocked issues
        if (issue.state === 'blocked') {
          unblockBtn.disabled = false;
        } else {
          unblockBtn.disabled = true;
        }
      }

      // ============ End Issue Action Functions ============

      function setupEventListeners() {
        els.issueList.addEventListener("click", (event) => {
          const card = event.target.closest(".issue-card");
          if (!card) return;
          const id = Number(card.dataset.id);
          if (!Number.isNaN(id)) selectIssue(id);
        });

        els.tabs.forEach(tab => {
          tab.addEventListener("click", () => {
            setActiveTab(tab.dataset.tab);
          });
        });

        // File editor event listeners
        const fileSelect = document.getElementById('file-select');
        if (fileSelect) {
          fileSelect.addEventListener('change', (e) => {
            const value = e.target.value;
            loadSelection(value);
          });
        }

        const saveBtn = document.getElementById('save-btn');
        if (saveBtn) {
          saveBtn.addEventListener('click', () => saveSelection());
        }

        const revertBtn = document.getElementById('revert-btn');
        if (revertBtn) {
          revertBtn.addEventListener('click', () => revertSelection());
        }

        // Issue action event listeners
        const retryBtn = document.getElementById('retry-btn');
        if (retryBtn) {
          retryBtn.addEventListener('click', () => retryIssue());
        }

        const unblockBtn = document.getElementById('unblock-btn');
        if (unblockBtn) {
          unblockBtn.addEventListener('click', () => unblockIssue());
        }

        // Warn about unsaved changes on page unload
        window.addEventListener('beforeunload', (e) => {
          if (isModified) {
            e.preventDefault();
            e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
          }
        });
      }

      function init() {
        setupEventListeners();
        connectWebSocket();
        pollFallback();

        // Initialize Ace Editor after DOM is ready
        if (window.ace) {
          const instance = initEditor();
          if (instance) {
            resetEditor();
          }
        }
      }

      document.addEventListener("DOMContentLoaded", init);
    })();
  </script>
</body>
</html>`;
