# File Editor Integration Guide

## Overview

This guide shows how to integrate Ace Editor into the ADLS dashboard for viewing and editing files **and** metadata (plan, PR fields, codegen summaries) directly in the browser.

## Backend Implementation ✅ COMPLETE

### API Endpoints (server.ts:103-524)

#### `GET /api/files/:path`
Read file contents with security checks.

**Security:**
- Blocks directory traversal (`..`, `~`, absolute paths)
- Blocks sensitive files (`.env`, `.git/`, credentials, keys)
- Blocks `node_modules/`, lockfiles
- Only allows: `examples/`, `apps/`, `packages/`, `docs/`, `scripts/`, `.agent-loop/`

**Response:**
```json
{
  "path": "examples/exponential-backoff/src/retry.ts",
  "content": "export function retry...",
  "mode": "typescript",
  "size": 1234
}
```

#### `PUT /api/files/:path`
Write file contents.

**Request:**
```json
{
  "content": "updated file contents..."
}
```

**Response:**
```json
{
  "success": true,
  "path": "examples/exponential-backoff/src/retry.ts",
  "size": 1245
}
```

#### `PUT /api/issues/:id/metadata`
Update editable issue metadata fields (plan, `prTitle`, `prBody`, `codeGenerationSummary`).

```json
{
  "field": "prBody",
  "value": "## Updated pull request body"
}
```

### Security Features

**isSafeFilePath() method:**
- Prevents directory traversal attacks
- Blocks sensitive file patterns
- Whitelist-based directory access
- Handles URL encoding

**Supported modes for syntax highlighting:**
- TypeScript, JavaScript, JSON
- HTML, CSS, Markdown
- Python, Go, Rust
- Shell, YAML, TOML, SQL

## Frontend Integration - Option 1: CDN (Recommended)

Add Ace Editor via CDN for zero build complexity.

### Step 1: Add Ace Editor to dashboard.ts

```typescript
// In the <head> section, add:
<script src="https://cdnjs.cloudflare.com/ajax/libs/ace/1.32.0/ace.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/ace/1.32.0/ext-language_tools.js"></script>
```

### Step 2: Add Editor Styles

```css
.file-editor-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.file-selector {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 12px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.file-selector select {
  flex: 1;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--primary);
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 0.85rem;
}

.editor-wrapper {
  position: relative;
  height: 600px;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
}

#file-editor {
  width: 100%;
  height: 100%;
  font-size: 14px;
}

.editor-toolbar {
  display: flex;
  gap: 8px;
  padding: 12px;
  background: var(--surface-muted);
  border-top: 1px solid var(--border);
  border-radius: 0 0 10px 10px;
}

.btn {
  padding: 8px 16px;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.85rem;
  transition: opacity 0.2s;
}

.btn:hover {
  opacity: 0.8;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-secondary {
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--primary);
}

.editor-status {
  margin-left: auto;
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
}

.status-dot.saved {
  background: var(--success);
}
```

### Step 3: Add Editor HTML to Code Tab

```html
<div class="tab-panel" id="tab-code">
  <div class="file-editor-container">
    <div class="file-selector">
      <label for="file-select">Select item:</label>
      <select id="file-select">
        <option value="">-- Select a file or metadata field --</option>
      </select>
      <button class="btn btn-secondary" onclick="refreshFileList()">Refresh</button>
    </div>

    <div class="editor-wrapper">
      <div id="file-editor"></div>
    </div>

    <div class="editor-toolbar">
      <button class="btn" id="save-btn" onclick="saveFile()" disabled>Save</button>
      <button class="btn btn-secondary" id="revert-btn" onclick="revertFile()" disabled>Revert</button>
      <div class="editor-status">
        <span class="status-dot" id="editor-status-dot"></span>
        <span id="editor-status-text">No file loaded</span>
      </div>
    </div>
  </div>

  <!-- Original generated files list (below editor) -->
  <div class="panel-section">
    <div class="panel-title">Generated Files</div>
    <div id="code-files" class="panel-body"></div>
  </div>
</div>
```

> ℹ️ The current dashboard implementation merges file and metadata editing into this selector. Options such as **Plan Text**, **PR Title**, **PR Body**, and **Codegen Summary** are injected alongside generated files, and the save handler dispatches to `/api/files/:path` or `/api/issues/:id/metadata` automatically. Review `apps/agent-loop/src/api/dashboard.ts` for the production wiring.

### Step 4: Add Editor JavaScript

> The production dashboard uses `loadSelection`/`saveSelection` helpers to route between files and metadata. The simplified excerpt below shows the core editor wiring; refer to `apps/agent-loop/src/api/dashboard.ts` for the complete implementation.

```javascript
let editor = null;
let currentFile = null;
let originalContent = null;
let isModified = false;

function initEditor() {
  if (window.ace) {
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

    editor.on('change', () => {
      if (currentFile && editor.getValue() !== originalContent) {
        setEditorStatus('modified', 'Modified');
        isModified = true;
        document.getElementById('save-btn').disabled = false;
        document.getElementById('revert-btn').disabled = false;
      } else {
        setEditorStatus('saved', 'Saved');
        isModified = false;
        document.getElementById('save-btn').disabled = true;
        document.getElementById('revert-btn').disabled = true;
      }
    });
  }
}

function setEditorStatus(status, text) {
  const dot = document.getElementById('editor-status-dot');
  const statusText = document.getElementById('editor-status-text');

  dot.className = \`status-dot \${status}\`;
  statusText.textContent = text;
}

async function loadFileIntoEditor(filePath) {
  if (!editor) {
    console.error('Editor not initialized');
    return;
  }

  if (isModified && !confirm('You have unsaved changes. Continue?')) {
    return;
  }

  try {
    setEditorStatus('', 'Loading...');
    document.getElementById('save-btn').disabled = true;
    document.getElementById('revert-btn').disabled = true;

    const response = await fetch(\`/api/files/\${encodeURIComponent(filePath)}\`);

    if (!response.ok) {
      throw new Error(\`Failed to load file: \${response.statusText}\`);
    }

    const data = await response.json();

    currentFile = data.path;
    originalContent = data.content;

    editor.setValue(data.content, -1);
    editor.session.setMode(\`ace/mode/\${data.mode}\`);

    setEditorStatus('saved', \`Loaded: \${data.path}\`);
    isModified = false;

  } catch (error) {
    console.error('Error loading file:', error);
    setEditorStatus('', 'Error loading file');
    alert(\`Failed to load file: \${error.message}\`);
  }
}

async function saveFile() {
  if (!currentFile || !isModified) return;

  try {
    setEditorStatus('', 'Saving...');

    const content = editor.getValue();
    const response = await fetch(\`/api/files/\${encodeURIComponent(currentFile)}\`, {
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

    setEditorStatus('saved', \`Saved: \${result.size} bytes\`);
    document.getElementById('save-btn').disabled = true;
    document.getElementById('revert-btn').disabled = true;

    // Show success notification
    setTimeout(() => {
      setEditorStatus('saved', \`\${currentFile}\`);
    }, 2000);

  } catch (error) {
    console.error('Error saving file:', error);
    setEditorStatus('modified', 'Error saving');
    alert(\`Failed to save file: \${error.message}\`);
  }
}

function revertFile() {
  if (!currentFile || !originalContent) return;

  if (confirm('Revert all changes to last saved version?')) {
    editor.setValue(originalContent, -1);
    isModified = false;
    setEditorStatus('saved', currentFile);
    document.getElementById('save-btn').disabled = true;
    document.getElementById('revert-btn').disabled = true;
  }
}

function populateFileSelector(files) {
  const select = document.getElementById('file-select');

  // Clear existing options except first
  while (select.options.length > 1) {
    select.remove(1);
  }

  // Add file options
  files.forEach(file => {
    const option = document.createElement('option');
    option.value = file;
    option.textContent = file;
    select.appendChild(option);
  });

  // Handle selection change
  select.onchange = (e) => {
    const filePath = e.target.value;
    if (filePath) {
      loadFileIntoEditor(filePath);
    }
  };
}

function refreshFileList() {
  // Get files from current issue's code.files
  const issueId = state.selectedIssueId;
  if (!issueId) return;

  const details = state.issueDetails.get(issueId);
  if (details?.code?.files) {
    populateFileSelector(details.code.files);
  }
}

// Initialize editor when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  if (window.ace) {
    initEditor();
  } else {
    console.warn('Ace Editor not loaded');
  }
});

// Warn about unsaved changes on page unload
window.addEventListener('beforeunload', (e) => {
  if (isModified) {
    e.preventDefault();
    e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
  }
});
```

### Step 5: Update renderDetail() function

```javascript
// In the renderDetail() function, when rendering code tab:
if (code) {
  // Populate file selector
  if (code.files && code.files.length > 0) {
    populateFileSelector(code.files);

    // Auto-load first file
    if (!currentFile && code.files[0]) {
      setTimeout(() => {
        document.getElementById('file-select').value = code.files[0];
        loadFileIntoEditor(code.files[0]);
      }, 100);
    }
  }

  // ... rest of code rendering
}
```

## Frontend Integration - Option 2: NPM Package

If you prefer to bundle Ace Editor:

```bash
bun add ace-builds
```

Then in your build process, import Ace:

```typescript
import ace from 'ace-builds';
import 'ace-builds/src-noconflict/mode-typescript';
import 'ace-builds/src-noconflict/theme-monokai';
```

## Features

### ✅ Syntax Highlighting
- Auto-detects language from file extension
- Supports 15+ languages
- Monokai dark theme (matches dashboard)

### ✅ Code Editing
- Auto-completion
- Bracket matching
- Line numbers
- Active line highlighting

### ✅ File Management
- File selector dropdown
- Load any file from issue's generated files
- Save changes with PUT request
- Revert to last saved version

### ✅ Status Indicators
- Dot indicator: Gray (no file), Yellow (modified), Green (saved)
- Status text shows current state
- Save/Revert buttons disabled until modified

### ✅ Safety Features
- Confirms before loading new file with unsaved changes
- Confirms before reverting changes
- Warns on page unload if unsaved changes
- Backend security prevents accessing sensitive files

## Keyboard Shortcuts

Ace Editor includes built-in shortcuts:
- `Ctrl+S` / `Cmd+S` - Save (need to wire this up)
- `Ctrl+F` / `Cmd+F` - Find
- `Ctrl+H` / `Cmd+H` - Find and replace
- `Ctrl+Z` / `Cmd+Z` - Undo
- `Ctrl+Shift+Z` / `Cmd+Shift+Z` - Redo

To wire up Ctrl+S:

```javascript
editor.commands.addCommand({
  name: 'save',
  bindKey: { win: 'Ctrl-S', mac: 'Command-S' },
  exec: () => {
    saveFile();
    return false; // Prevent default browser save
  }
});
```

## Testing

```bash
# Start the dashboard (binds to 127.0.0.1 by default)
bun run serve

# Test file read endpoint
curl http://127.0.0.1:3939/api/files/examples/exponential-backoff/src/retry.ts | jq '.'

# Test file write endpoint
curl -X PUT http://127.0.0.1:3939/api/files/examples/test.ts \
  -H "Content-Type: application/json" \
  -d '{"content": "export const test = true;\n"}'

# Test metadata update
curl -X PUT http://127.0.0.1:3939/api/issues/20/metadata \
  -H "Content-Type: application/json" \
  -d '{"field":"prTitle","value":"Updated title"}'

# Test security (should fail)
curl http://127.0.0.1:3939/api/files/../.env
# Response: "Access denied: unsafe file path"

curl http://127.0.0.1:3939/api/files/node_modules/test.js
# Response: "Access denied: unsafe file path"
```

## Production Considerations

### Security Hardening
1. **Add authentication** - Only authenticated users should edit files
2. **Add authorization** - Role-based access control
3. **Add audit logging** - Track all file modifications
4. **Add file backups** - Keep history of changes
5. **Add diff view** - Show what changed before saving

### Performance
1. **Lazy load editor** - Only load when Code tab is active
2. **Cache file contents** - Reduce API calls
3. **Debounce status updates** - Don't update on every keystroke
4. **Stream large files** - For files >1MB

### UX Enhancements
1. **File tree view** - Navigate directory structure
2. **Multiple tabs** - Edit multiple files simultaneously
3. **Split view** - Compare files side-by-side
4. **Search across files** - Find in all generated files
5. **Syntax validation** - Real-time TypeScript error checking

## Next Steps

1. ✅ Add backend file endpoints (DONE)
2. Add Ace Editor CDN to dashboard.ts
3. Add editor styles and HTML
4. Add editor JavaScript functions
5. Wire up to Code tab
6. Test with real files
7. Add keyboard shortcuts
8. Add file tree view (future)

---

**Status:** Backend complete, frontend integration guide ready
**Security:** ✅ Path validation, whitelist-based access
**API:** GET/PUT `/api/files/:path`
