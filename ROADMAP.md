# ADLS Development Roadmap

**Project:** Autonomous Development Loop System (ADLS)
**Repository:** cc_codex_bun
**Last Updated:** 2025-10-09

---

## Executive Summary

ADLS is an autonomous development system that processes GitHub issues through a full PLAN→IMPLEMENT→VERIFY→REVIEW→INTEGRATE→DONE lifecycle with intelligent retry feedback loops and dual-model validation (Claude + Codex).

**Current Status:** Phase 2C Complete (80% of core functionality)
**Next Milestone:** Phase 3 - Safety & Learning (20% remaining)
**Production Target:** Q1 2026

---

## Phase Overview

| Phase | Status | Completion | Timeline | Key Deliverables |
|-------|--------|------------|----------|------------------|
| **Phase 1** | ✅ COMPLETE | 100% | Oct 6-7, 2025 | Core infrastructure, AI wrappers, renderer |
| **Phase 2A** | ✅ COMPLETE | 100% | Oct 6-7, 2025 | Validation plugins (visual, DOM, escalation) |
| **Phase 2B** | ✅ COMPLETE | 100% | Oct 7-8, 2025 | Full orchestrator, queue, retry logic |
| **Phase 2C** | ✅ COMPLETE | 100% | Oct 8-9, 2025 | E2E validation, documentation |
| **Phase 3** | 🚧 IN PROGRESS | 0% | Oct 9-30, 2025 | Safety & Learning features |
| **Phase 4** | 📋 PLANNED | 0% | Nov 2025 | GitHub automation, full autonomy |
| **Phase 5** | 📋 PLANNED | 0% | Dec 2025 | Production deployment, monitoring |

**Overall Progress:** 80% complete (8 of 10 major features)

---

## Phase 1: Foundation (✅ Complete)

### Goals
Build core infrastructure for autonomous development loop.

### Issues
- [x] #1 - Prerequisites Setup (Environment & Authentication)
- [x] #2 - Root Workspace Setup (Bun Monorepo Structure)
- [x] #3 - Core Types Package (@adls/core)
- [x] #4 - AI Wrappers Package (@adls/ai - Claude SDK + Codex CLI)
- [x] #5 - Playwright Renderer Package (@adls/render)
- [x] #6 - Test Fixture (KDP Word Search Puzzle Page)

### Deliverables
- ✅ Bun monorepo with 4 packages
- ✅ Claude Agent SDK wrapper (session-based auth)
- ✅ Codex CLI wrapper (subprocess + JSONL parsing)
- ✅ Playwright HTML→PNG renderer
- ✅ Core types (Issue, IssueQueue, ToolPlugin, etc.)
- ✅ Test fixtures for validation

### Metrics
- **Duration:** 2 days
- **Lines of Code:** ~2,000
- **Test Coverage:** Core types + AI wrappers tested

---

## Phase 2A: Validation Plugins (✅ Complete)

### Goals
Implement validator plugins for VERIFY and REVIEW stages.

### Issues
- [x] #7 - VisualValidationPlugin (Dual Vision Cross-Validation)
- [x] #8 - DevToolsInspectorPlugin (DOM Inspection via Playwright)
- [x] #9 - EscalationGatePlugin (GitHub Escalation Handler)

### Deliverables
- ✅ **VisualValidationPlugin:** Claude + Codex vision with disagreement detection
- ✅ **DevToolsInspectorPlugin:** Playwright-based margin/dimension validation
- ✅ **EscalationGatePlugin:** GitHub comment posting on failures
- ✅ Report Writer: Combined markdown reports

### Metrics
- **Duration:** 1 day
- **Lines of Code:** ~1,500
- **Plugins:** 3 validators

---

## Phase 2B: Orchestration (✅ Complete)

### Goals
Build full lifecycle orchestrator with retry logic.

### Issues
- [x] #10 - Agent Loop Orchestrator (VERIFY→REVIEW Runner)
- [x] (Implicit) - Full orchestrator with 7-state lifecycle
- [x] (Implicit) - IssueQueue with persistence
- [x] (Implicit) - Retry feedback loop

### Deliverables
- ✅ **Orchestrator:** READY→PLAN→IMPLEMENT→VERIFY→REVIEW→INTEGRATE→DONE
- ✅ **IssueQueue:** State machine with file persistence
- ✅ **Retry Logic:** verify/review failures → implement with findings
- ✅ **Retry Logger:** Structured JSONL event logging
- ✅ **Planner Plugin:** Claude-powered plan generation
- ✅ **Code Generator Plugins:** Claude + Codex implementations
- ✅ **Validator Plugins:** TypeScript compiler, Bun test runner
- ✅ **Review Plugin:** Codex code quality review

### Metrics
- **Duration:** 2 days
- **Lines of Code:** ~4,500
- **Plugins:** 7 total (2 implementers, 4 validators, 1 reviewer)

---

## Phase 2C: Validation & Documentation (✅ Complete)

### Goals
Comprehensive testing and documentation.

### Issues
- [x] #11 - End-to-End Validation (Complete VERIFY→REVIEW Workflow)
- [x] #12 - Escalation Test
- [x] #15 - Link Fix Test (duplicate of #12)

### Deliverables
- ✅ E2E test suite (5 scenarios, 100% pass rate)
- ✅ Validation summary (VALIDATION_SUMMARY.md)
- ✅ Source file documentation (docs/source-file-summary.md)
- ✅ Implementation guide (IMPLEMENTATION_GUIDE.md)
- ✅ Codex validation guide (DEV_PLAN_CODEX_VALIDATION.md)
- ✅ Example projects (sudoku-generator, retry-utility)

### Metrics
- **Duration:** 2 days
- **Test Coverage:** 5 E2E scenarios
- **Documentation:** ~50 pages
- **Performance:** ~17s per validation (under 120s target)

---

## Phase 3: Safety & Learning (🚧 In Progress)

### Goals
Add safety features and pattern learning for improved success rates.

### Issues
- [ ] #16 - **Implement RollbackManager** (CRITICAL)
  - Priority: 🔴 CRITICAL
  - Effort: 3-4 days
  - Status: Not started
  - Blockers: None

- [ ] #17 - **Complete Cost Tracking** (MEDIUM)
  - Priority: 🟡 MEDIUM
  - Effort: 1 day
  - Status: Not started
  - Blockers: None (infrastructure exists)

- [ ] #18 - **Implement DependencyGraph** (HIGH)
  - Priority: 🔴 HIGH
  - Effort: 2-3 days
  - Status: Not started
  - Blockers: None

- [ ] #19 - **Implement Pattern Learning** (MEDIUM)
  - Priority: 🟡 MEDIUM
  - Effort: 4-5 days
  - Status: Not started
  - Blockers: None (benefits from #17)

### Deliverables
- RollbackManager for safe state recovery
- Git snapshots before stage transitions
- Auto-rollback on test failure (>10%) or coverage drop (>5%)
- Cost tracking from AI wrapper token usage
- Budget enforcement per issue
- DependencyGraph for issue relationships
- Cycle detection and auto-unblocking
- Pattern library from successful attempts
- Approach suggestions for new issues

### Metrics (Estimated)
- **Duration:** 2-3 weeks
- **Lines of Code:** ~2,000
- **Components:** 4 new classes
- **Success Rate Improvement:** +20-30% (via pattern learning)
- **Cost Reduction:** -15-20% (via budget enforcement)

---

## Phase 4: Full Autonomy (📋 Planned)

### Goals
Enable true autonomous operation with GitHub integration.

### Planned Issues
- [ ] #20 - **Auto-PR Creation with Quality Gates**
  - Uncomment orchestrator.ts:739
  - Add `gh pr create` logic
  - Enforce coverage ≥80%, risk ≤30%
  - Effort: 2-3 days

- [ ] #21 - **Issue Ingestion from GitHub**
  - Poll GitHub API for new issues with label `autogen`
  - Webhook server (optional)
  - Auto-seed queue on new issues
  - Effort: 2-3 days

- [ ] #22 - **Issue State Synchronization**
  - Update GitHub labels based on queue state
  - Auto-close on completion
  - Auto-comment with progress updates
  - Effort: 1-2 days

- [ ] #23 - **Risk Scoring**
  - File sensitivity analysis
  - Change magnitude scoring
  - Protected file patterns
  - Effort: 2 days

### Deliverables
- Automatic PR creation + merge (with quality gates)
- GitHub issue ingestion (webhook or polling)
- Issue label synchronization
- Risk scoring and protected file patterns
- True end-to-end autonomy (issue → merged PR)

### Metrics (Estimated)
- **Duration:** 1-2 weeks
- **Lines of Code:** ~800
- **Autonomy Level:** 95% (human only for high-risk changes)

---

## Phase 5: Production Deployment (📋 Planned)

### Goals
Make system production-ready for team use.

### Planned Issues
- [ ] #24 - **WebSocket API + Dashboard**
  - Real-time progress updates
  - Web UI for queue visualization
  - Live log streaming
  - Effort: 3-4 days

- [ ] #25 - **Monitoring & Alerting**
  - Prometheus metrics
  - Grafana dashboards
  - Alerting on failures
  - Effort: 2-3 days

- [ ] #26 - **Docker Deployment**
  - Dockerfile for orchestrator
  - Docker Compose for full stack
  - CI/CD with GitHub Actions
  - Effort: 2-3 days

- [ ] #27 - **CLI Enhancements**
  - `adls queue add/list/remove`
  - `adls run --issue 123`
  - `adls status --watch`
  - Effort: 2 days

### Deliverables
- WebSocket API on port 3000
- Web dashboard for queue/progress visualization
- Prometheus metrics + Grafana dashboards
- Docker containers + deployment scripts
- CI/CD pipeline with GitHub Actions
- Enhanced CLI for team workflows

### Metrics (Estimated)
- **Duration:** 2-3 weeks
- **Lines of Code:** ~1,000
- **Deployment:** Docker-based, one-command setup

---

## Feature Completion Matrix

| Feature | Phase 1 | Phase 2A | Phase 2B | Phase 2C | Phase 3 | Phase 4 | Phase 5 |
|---------|---------|----------|----------|----------|---------|---------|---------|
| **Infrastructure** | ✅ | | | | | | |
| Core types | ✅ | | | | | | |
| AI wrappers | ✅ | | | | | | |
| Renderer | ✅ | | | | | | |
| Test fixtures | ✅ | | | | | | |
| **Validation** | | ✅ | | | | | |
| Visual validation | | ✅ | | | | | |
| DOM inspection | | ✅ | | | | | |
| Escalation gate | | ✅ | | | | | |
| **Orchestration** | | | ✅ | | | | |
| 7-state lifecycle | | | ✅ | | | | |
| IssueQueue | | | ✅ | | | | |
| Retry logic | | | ✅ | | | | |
| Planner | | | ✅ | | | | |
| Code generator | | | ✅ | | | | |
| Validators | | | ✅ | | | | |
| **Testing** | | | | ✅ | | | |
| E2E tests | | | | ✅ | | | |
| Documentation | | | | ✅ | | | |
| **Safety** | | | | | 🚧 | | |
| Rollback manager | | | | | 🚧 | | |
| Cost tracking | | | | | 🚧 | | |
| Dependency graph | | | | | 🚧 | | |
| Pattern learning | | | | | 🚧 | | |
| **Autonomy** | | | | | | 📋 | |
| Auto-PR | | | | | | 📋 | |
| Issue ingestion | | | | | | 📋 | |
| Risk scoring | | | | | | 📋 | |
| **Production** | | | | | | | 📋 |
| WebSocket API | | | | | | | 📋 |
| Monitoring | | | | | | | 📋 |
| Docker deploy | | | | | | | 📋 |

**Legend:**
- ✅ Complete
- 🚧 In Progress
- 📋 Planned
- (blank) Not applicable

---

## Timeline

```
Oct 2025          Nov 2025              Dec 2025            Jan 2026
|-----------------|---------------------|-------------------|----------------|
Phase 1-2C        Phase 3               Phase 4           Phase 5
(COMPLETE)        (Safety & Learning)   (Full Autonomy)   (Production)
    ✅            🚧 2-3 weeks          📋 1-2 weeks      📋 2-3 weeks

              ↓ We are here
```

### Milestones

- **Oct 9, 2025** ✅ - Phase 2C complete, 80% functionality delivered
- **Oct 30, 2025** 🚧 - Phase 3 complete, safety features + pattern learning
- **Nov 15, 2025** 📋 - Phase 4 complete, full GitHub automation
- **Dec 15, 2025** 📋 - Phase 5 complete, production deployment
- **Jan 1, 2026** 📋 - Team adoption, autonomous dev at scale

---

## Success Metrics

### Current (Phase 2C Complete)
- ✅ **7-state lifecycle** - All stages implemented
- ✅ **Plugin architecture** - 7 plugins (implementers, validators, reviewers)
- ✅ **Dual-model validation** - Claude + Codex vision cross-check
- ✅ **Retry feedback loop** - Findings passed to next attempt
- ✅ **Performance** - ~17s per validation (< 120s target)
- ✅ **Test coverage** - 100% E2E scenarios pass

### Target (Phase 3 Complete)
- 🎯 **Rollback safety** - Auto-recovery from bad states
- 🎯 **Cost control** - Budget enforcement per issue
- 🎯 **Dependency management** - Parallel work on independent issues
- 🎯 **Pattern learning** - 20-30% success rate improvement
- 🎯 **Cost reduction** - 15-20% via pattern reuse

### Target (Phase 4 Complete)
- 🎯 **Full autonomy** - GitHub issue → merged PR
- 🎯 **Quality gates** - Coverage ≥80%, risk ≤30%
- 🎯 **Risk awareness** - Protected files, change magnitude scoring
- 🎯 **Human oversight** - Only for high-risk changes

### Target (Phase 5 Complete)
- 🎯 **Team-ready** - Web dashboard, CLI, monitoring
- 🎯 **Production-ready** - Docker deployment, CI/CD
- 🎯 **Observable** - Metrics, dashboards, alerting
- 🎯 **Scalable** - Handle multiple concurrent issues

---

## Risk Assessment

### Current Risks (Phase 3)

**Technical Risks:**
- 🟡 **Rollback complexity** - Git operations can fail, need robust error handling
  - Mitigation: Comprehensive testing, fallback to stash

- 🟡 **Pattern quality** - Learned patterns may be too specific or incorrect
  - Mitigation: Confidence scoring, manual pattern review

- 🟢 **Dependency cycles** - Need robust cycle detection
  - Mitigation: DFS-based algorithm, well-tested

**Operational Risks:**
- 🟡 **Cost overruns** - LLM costs can escalate without budgets
  - Mitigation: Phase 3 adds cost tracking + enforcement

- 🟢 **Performance** - Current performance is well under targets
  - No mitigation needed

### Future Risks (Phase 4-5)

**Technical Risks:**
- 🟡 **GitHub rate limits** - Auto-PR/comment spam could hit limits
  - Mitigation: Rate limiting, batching

- 🟡 **Security** - Autonomous code changes could introduce vulnerabilities
  - Mitigation: Risk scoring, protected files, quality gates

**Operational Risks:**
- 🟡 **Team adoption** - Developers may not trust autonomous system
  - Mitigation: Gradual rollout, human review for high-risk

- 🟢 **Maintenance** - System is well-documented, testable
  - No mitigation needed

**Legend:**
- 🔴 HIGH - Blocks progress
- 🟡 MEDIUM - Manageable with mitigation
- 🟢 LOW - Minor concern

---

## Dependencies

### External Dependencies
- **Bun** - Runtime, package manager, test runner
- **Playwright** - Browser automation for rendering + DOM inspection
- **Claude Agent SDK** - Claude API access via session credentials
- **Codex CLI** - OpenAI Codex access via CLI
- **GitHub CLI** - Issue management, PR creation, comments
- **Git** - Version control, snapshots (Phase 3+)

### Internal Dependencies
- **packages/core** - Shared types, queue, policy
- **packages/ai** - AI wrappers (Claude + Codex)
- **packages/render** - Playwright renderer
- **packages/plugins** - All plugins (validators, implementers, reviewers)
- **apps/agent-loop** - Main orchestrator application

### Dependency Order (Phase 3)
1. #17 (Cost Tracking) - Independent, quick win
2. #16 (RollbackManager) - Critical for safety
3. #18 (DependencyGraph) - Independent of others
4. #19 (Pattern Learning) - Benefits from #17 cost data

---

## Resource Requirements

### Development Team
- **Current:** 1 developer (80% utilization)
- **Phase 3:** 1 developer full-time (2-3 weeks)
- **Phase 4-5:** 1-2 developers (4-5 weeks)

### Infrastructure
- **Current:** Local development only
- **Phase 3:** Local development + artifact storage (< 1GB)
- **Phase 4:** GitHub API access (within free tier)
- **Phase 5:** Docker host (2 CPU, 4GB RAM), monitoring stack

### Budget
- **Phase 1-2C:** ~$50 in LLM API costs (testing)
- **Phase 3:** ~$100 (extensive testing, pattern learning)
- **Phase 4:** ~$150 (GitHub automation testing)
- **Phase 5:** ~$50/month (hosting + monitoring)

**Total Investment:** ~$300 one-time + $50/month ongoing

---

## Known Limitations

### Current (Phase 2C)
1. **Codex CLI timeouts** - JSON format prompts hang, use Claude-only mode
2. **Manual GitHub escalation testing** - Avoids test pollution
3. **No rollback** - Bad code stays on disk until manual cleanup
4. **No cost tracking** - Token usage not aggregated
5. **No dependency management** - Issues processed independently
6. **No pattern learning** - Each issue starts from scratch

### After Phase 3
1. **No auto-PR** - Human creates PRs manually
2. **No issue ingestion** - Human seeds queue manually
3. **No risk scoring** - All changes treated equally
4. **No web UI** - CLI-only interface

### After Phase 4
1. **No monitoring** - No dashboards or alerting
2. **No Docker deployment** - Manual setup required
3. **No enhanced CLI** - Basic commands only

---

## Next Actions

### Immediate (This Week)
1. ✅ Create Phase 3 GitHub issues (#16-#19)
2. ✅ Close Phase 2C issues (#11, #12, #15)
3. ✅ Create ROADMAP.md (this document)
4. 🚧 Start implementation: #17 (Cost Tracking) - Easy win, 1 day

### Short Term (Next 2 Weeks)
1. Complete #17 (Cost Tracking)
2. Complete #16 (RollbackManager) - Critical for safety
3. Complete #18 (DependencyGraph)
4. Complete #19 (Pattern Learning)
5. Validate Phase 3 with E2E tests

### Medium Term (Next Month)
1. Plan Phase 4 features (auto-PR, issue ingestion)
2. Create Phase 4 GitHub issues
3. Begin implementation of Phase 4

---

## References

- **Full Spec:** `doc.md` - Complete ADLS architecture (8,818 lines)
- **Vertical Slice:** `doc2.md` - VERIFY→REVIEW spec (821 lines)
- **Implementation Guide:** `IMPLEMENTATION_GUIDE.md` - Step-by-step build instructions
- **Codex Validation:** `DEV_PLAN_CODEX_VALIDATION.md` - Validated Codex CLI integration
- **Source Summary:** `docs/source-file-summary.md` - File-by-file implementation details
- **Validation Summary:** `VALIDATION_SUMMARY.md` - E2E test results
- **Setup Guide:** `README.md` - Quick start instructions

---

## Changelog

### 2025-10-09
- Created ROADMAP.md
- Closed Phase 2C issues (#11, #12, #15)
- Created Phase 3 issues (#16-#19)
- Documented current status (80% complete)

---

**Maintained by:** ADLS Development Team
**Contact:** See README.md for project information
**License:** See LICENSE file
