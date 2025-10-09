# Link Fixes - October 8, 2025

## Issues Fixed

### 1. Combined Report Relative Links ✅

**Problem:** Combined reports linked to individual reports using full paths like:
```markdown
- [issue-12-visual-validation.md](.agent-loop/validation-reports/issue-12-visual-validation.md)
```

Since the combined report itself lives in `.agent-loop/validation-reports/`, these paths resolved to:
```
.agent-loop/validation-reports/.agent-loop/validation-reports/issue-12-visual-validation.md
```
...which doesn't exist (404).

**Solution:** Changed to filename-only relative links:
```markdown
- [issue-15-visual-validation.md](issue-15-visual-validation.md)
```

**File:** `packages/plugins/src/report-writer.ts:202`

**Change:**
```typescript
// Before
return `  - [${filename}](${path})`;

// After
return `  - [${filename}](${filename})`;
```

### 2. GitHub Escalation Comment URLs ✅

**Problem:** GitHub comments linked to local report files using relative paths:
```markdown
- 📊 [Combined Validation Report](.agent-loop/validation-reports/issue-12-combined.md)
```

GitHub resolves these relative to the issue URL (not the repo tree), resulting in:
```
https://github.com/owner/repo/issues/.agent-loop/validation-reports/issue-12-combined.md
```
...which doesn't exist (404).

**Solution:** Changed to local-only instructions instead of broken links:
```markdown
### Detailed Reports (Local)

The following validation reports are available in your local repository:

\`\`\`
.agent-loop/validation-reports/issue-15-combined.md
.agent-loop/validation-reports/issue-15-visual-validation.md
.agent-loop/validation-reports/issue-15-devtools-inspector.md
\`\`\`

**View locally:**
\`\`\`bash
cat .agent-loop/validation-reports/issue-15-combined.md
\`\`\`

---

**Action needed:** Please review the findings above. Detailed validation reports are available in the agent's local working directory.
```

**File:** `packages/plugins/src/escalation-gate.ts:200`

**Rationale:**
- Reports are generated locally and not committed to repo at time of escalation
- GitHub comments can't access local files
- Instructing reviewers to check the agent's local working directory is clearer than suggesting they "pull changes"

## Testing

### Combined Report Links

**Test Issue #8001:**
```bash
CODEX_CLI_DISABLED=true GITHUB_ESCALATION_DISABLED=true \
  bun apps/agent-loop/src/main.ts examples/wordsearch/bad-margins.html 8001
```

**Verified:**
```bash
$ cd .agent-loop/validation-reports
$ ls -la issue-8001*.md
-rw-r--r-- issue-8001-combined.md
-rw-r--r-- issue-8001-devtools-inspector.md
-rw-r--r-- issue-8001-visual-validation.md

$ grep "Individual Reports:" issue-8001-combined.md
  - [issue-8001-visual-validation.md](issue-8001-visual-validation.md)
  - [issue-8001-devtools-inspector.md](issue-8001-devtools-inspector.md)
```

✅ Links are now relative filenames in same directory

### GitHub Escalation Comments

**Test Issue #15:**
```bash
CODEX_CLI_DISABLED=true \
  bun apps/agent-loop/src/main.ts examples/wordsearch/bad-margins.html 15
```

**Verified:**
```bash
$ gh issue view 15 --comments | grep -A 10 "Detailed Reports"
### Detailed Reports (Local)

The following validation reports are available in your local repository:

\`\`\`
.agent-loop/validation-reports/issue-15-combined.md
.agent-loop/validation-reports/issue-15-visual-validation.md
.agent-loop/validation-reports/issue-15-devtools-inspector.md
\`\`\`
```

✅ No broken links, clear local viewing instructions

## Future Enhancements

### Option 1: Commit Reports Before Escalation

```typescript
// In escalation-gate.ts, before posting comment:
await this.commitReports(issueId);
const branch = await this.getCurrentBranch();
const repo = await this.getCurrentRepo();

// Then use full GitHub URLs:
const reportUrl = `https://github.com/${repo}/blob/${branch}/.agent-loop/validation-reports/issue-${issueId}-combined.md`;
```

**Pros:** Clickable links in GitHub comments
**Cons:** Pollutes git history, requires write access

### Option 2: Upload as GitHub Issue Comments

```typescript
// Upload reports as separate comments
for (const report of reports) {
  await this.postGitHubComment(issueId, `\`\`\`markdown\n${report}\n\`\`\``);
}
```

**Pros:** All info in GitHub UI
**Cons:** Long comments, harder to read

### Option 3: GitHub Gists

```typescript
// Create a gist with all reports
const gistUrl = await this.createGist(reports);
// Link to gist in comment
```

**Pros:** Clean, shareable, no repo pollution
**Cons:** Requires gist API permissions

## Files Modified

- `packages/plugins/src/report-writer.ts` - Fixed combined report links
- `packages/plugins/src/escalation-gate.ts` - Changed to local-only instructions
- `docs/LINK_FIXES.md` - This document

## Related Issues

- GitHub Issue #15 - Test escalation with fixed links
- Test artifacts in `.agent-loop/validation-reports/issue-{8001,15}-*.md`

---

*Link fixes completed October 8, 2025*
