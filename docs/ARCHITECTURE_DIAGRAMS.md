# ADLS Architecture Flow Diagrams

## 1. High-Level System Architecture

```mermaid
graph TB
    subgraph "Entry Points"
        GH[GitHub Issues]
        CLI[CLI Commands]
        API[WebSocket API]
    end

    subgraph "Core Orchestration"
        Q[IssueQueue<br/>Priority + Concurrency]
        O[Orchestrator<br/>State Machine]
        DG[DependencyGraph<br/>Blocks/Depends-On]
    end

    subgraph "AI Agents"
        Claude[Claude Sonnet 4.5<br/>Planning + Review]
        Codex[Codex gpt-5-codex<br/>Implementation + Validation]
    end

    subgraph "Validation Stack"
        TS[TypeScript Compiler]
        Test[Bun Test Runner]
        CR[Codex Code Review]
        VV[Visual Validation<br/>optional]
    end

    subgraph "Persistence"
        QF[Queue JSON<br/>.agent-loop/queue-state.json]
        AF[Artifacts<br/>.agent-loop/artifacts/]
        VR[Validation Reports<br/>.agent-loop/validation-reports/]
    end

    subgraph "Output"
        Files[Generated Code]
        PR[Pull Request]
        GHC[GitHub Comments]
    end

    GH --> Q
    CLI --> Q
    API --> Q

    Q --> O
    O <--> DG

    O --> Claude
    O --> Codex

    Claude --> |Plan| O
    Codex --> |Code| O
    Codex --> |Review| O

    O --> TS
    O --> Test
    O --> CR
    O --> VV

    TS --> |Findings| O
    Test --> |Findings| O
    CR --> |Findings| O
    VV --> |Findings| O

    O --> QF
    O --> AF
    O --> VR

    O --> Files
    O --> PR
    O --> GHC

    style Claude fill:#e1f5ff
    style Codex fill:#ffe1f5
    style O fill:#fff3cd
    style Q fill:#d4edda
```

## 2. Issue Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> ready: Issue created

    ready --> plan: Start planning
    plan --> implement: Plan approved
    plan --> failed: Planning error

    implement --> verify: Code generated
    implement --> failed: Generation error
    implement --> implement: Retry (max 3)

    verify --> review: Tests pass
    verify --> implement: Tests fail<br/>(with feedback)
    verify --> failed: Max retries

    review --> integrate: Quality approved
    review --> implement: Quality issues<br/>(with feedback)
    review --> failed: Max retries

    integrate --> done: PR created
    integrate --> failed: Integration error

    done --> [*]
    failed --> [*]

    blocked --> ready: Dependency unblocked

    note right of ready
        Priority: 0-100
        Attempts: 0/3
        Dependencies: []
    end note

    note right of plan
        Plugin: PlannerPlugin
        Agent: Claude
        Output: planJson
    end note

    note right of implement
        Plugin: CodexCodeGeneratorPlugin
        Agent: Codex
        Output: files[]
        Feedback: previousErrors
    end note

    note right of verify
        Plugins:
        - TypeScriptCompilerPlugin
        - TestRunnerPlugin
        Findings: errors/warnings
    end note

    note right of review
        Plugin: CodexReviewPlugin
        Agent: Codex
        Quality checks
    end note

    note right of integrate
        Generate PR
        Include metadata
        Auto-merge (optional)
    end note
```

## 3. Multi-Agent Workflow (Claude + Codex)

```mermaid
sequenceDiagram
    participant User
    participant Queue
    participant Orch as Orchestrator
    participant Claude
    participant Codex
    participant FS as File System
    participant Git

    User->>Queue: Create issue #3000
    Queue->>Orch: Dequeue (priority 50)

    Note over Orch: State: ready → plan

    Orch->>Claude: Generate plan
    Note right of Claude: PlannerPlugin<br/>claude-sonnet-4.5<br/>16-20s
    Claude->>Claude: Read issue context<br/>Analyze requirements<br/>Design architecture
    Claude-->>Orch: planJson (steps, files, criteria)

    Note over Orch: State: plan → implement

    Orch->>Codex: Generate code
    Note right of Codex: CodexCodeGeneratorPlugin<br/>gpt-5-codex<br/>180-600s (medium/high)
    Codex->>Codex: Read plan<br/>Read reference patterns<br/>Generate files
    Codex-->>Orch: files[] (path + content)

    Orch->>FS: Write files
    FS-->>Orch: Files written

    Note over Orch: State: implement → verify

    Orch->>FS: Run TypeScript compiler
    FS-->>Orch: Compilation results

    Orch->>FS: Run tests (bun test)
    FS-->>Orch: Test results

    alt Tests fail
        Note over Orch: Store verifyFindings
        Note over Orch: State: verify → implement (retry)
        Orch->>Codex: Generate code (with feedback)
        Note right of Codex: previousErrors + attemptNumber
        Codex-->>Orch: Improved files[]
        Orch->>FS: Write files
        Orch->>FS: Run tests again
    end

    Note over Orch: State: verify → review

    Orch->>Codex: Review code quality
    Note right of Codex: CodexReviewPlugin<br/>gpt-5-codex<br/>30-60s
    Codex->>Codex: Check completeness<br/>Check quality<br/>Check tests<br/>Check docs
    Codex-->>Orch: reviewFindings[]

    alt Quality issues
        Note over Orch: Store reviewFindings
        Note over Orch: State: review → implement (retry)
        Orch->>Codex: Generate code (with quality feedback)
        Codex-->>Orch: Improved files[]
    end

    Note over Orch: State: review → integrate

    Orch->>Git: Create feature branch
    Orch->>Git: Commit files
    Orch->>Git: Create PR
    Git-->>User: PR URL

    Note over Orch: State: integrate → done

    Orch->>Queue: Mark done
    Queue-->>User: Issue closed
```

## 4. Prompt Construction Flow

```mermaid
graph TB
    subgraph "PLAN Stage - PlannerPlugin"
        P1[Issue Context] --> PP[Build Planner Prompt]
        P2[planner-system.md] --> PP
        P3[Similar Patterns] --> PP
        PP --> CP[Claude API Call]
        CP --> PJ[Parse planJson]
        PJ --> PA[Save Artifact<br/>issue-XXXX-plan.json]
    end

    subgraph "IMPLEMENT Stage - CodexCodeGeneratorPlugin"
        I1[planJson] --> IP[Build Generator Prompt]
        I2[code-generator-system.md] --> IP
        I3[Reference Patterns<br/>examples/sudoku-generator] --> IP
        I4[previousErrors<br/>attemptNumber] --> IP
        IP --> IU[Build User Prompt<br/>Issue + Plan + Patterns]
        IU --> IC[Codex CLI Exec]
        IC --> IPJ[Parse JSON Response]
        IPJ --> IW[Write Files to Disk]
        IW --> IA[Save Artifact<br/>issue-XXXX-code.json]
    end

    subgraph "REVIEW Stage - CodexReviewPlugin"
        R1[planJson] --> RP[Build Review Prompt]
        R2[Generated Files] --> RP
        R3[Acceptance Criteria] --> RP
        RP --> RC[Codex CLI Exec]
        RC --> RJ[Parse Review JSON]
        RJ --> RF[Extract Findings]
        RF --> RA[Save Artifact<br/>issue-XXXX-review.json]
    end

    PA --> I1
    IA --> R2
    RF --> I4

    style PP fill:#e1f5ff
    style IP fill:#ffe1f5
    style RP fill:#ffe1f5
```

## 5. File Creation Workflow

```mermaid
graph LR
    subgraph "Input"
        Plan[planJson.filesToCreate]
        Ref[Reference Patterns]
    end

    subgraph "Generation"
        Codex[Codex gpt-5-codex]
        Parse[Parse JSON Response]
        Valid[Validate Structure]
    end

    subgraph "Writing"
        Check{File exists?}
        Mkdir[Create directories]
        Write[Write file content]
        Save[Save to disk]
    end

    subgraph "Validation"
        TSC[TypeScript Compiler]
        Test[Bun Test Runner]
    end

    subgraph "Artifacts"
        ArtJSON[Artifacts JSON<br/>timestamp, model, files]
        Report[Validation Report<br/>findings, suggestions]
    end

    Plan --> Codex
    Ref --> Codex

    Codex --> Parse
    Parse --> Valid

    Valid --> |files[]| Check
    Check --> |No| Mkdir
    Check --> |Yes| Write
    Mkdir --> Write
    Write --> Save

    Save --> TSC
    Save --> Test

    TSC --> Report
    Test --> Report

    Save --> ArtJSON
    Report --> ArtJSON

    style Codex fill:#ffe1f5
    style Save fill:#d4edda
    style ArtJSON fill:#fff3cd
```

## 6. Feedback Loop Architecture

```mermaid
graph TB
    subgraph "Attempt 1"
        A1G[Generate Code] --> A1V{Verify}
        A1V --> |Pass| A1R[Review]
        A1V --> |Fail| A1F[Capture Findings]
    end

    subgraph "Attempt 2 - With Feedback"
        A2F[Load previousErrors] --> A2P[Build Enhanced Prompt]
        A2A[attemptNumber = 1] --> A2P
        A2P --> A2G[Generate Code<br/>with context]
        A2G --> A2V{Verify}
        A2V --> |Pass| A2R[Review]
        A2V --> |Fail| A2F2[Capture Findings]
    end

    subgraph "Attempt 3 - Final Retry"
        A3F[Load previousErrors] --> A3P[Build Enhanced Prompt]
        A3A[attemptNumber = 2] --> A3P
        A3P --> A3G[Generate Code<br/>with more context]
        A3G --> A3V{Verify}
        A3V --> |Pass| A3R[Review]
        A3V --> |Fail| Failed[Mark FAILED]
    end

    A1F --> A2F
    A2F2 --> A3F

    A1R --> |Quality issues| A2F
    A2R --> |Quality issues| A3F
    A3R --> |Quality issues| Failed

    style A1G fill:#ffe1f5
    style A2G fill:#ffe1f5
    style A3G fill:#ffe1f5
    style Failed fill:#f8d7da
```

## 7. Validation Stack

```mermaid
graph TB
    subgraph "VERIFY Stage"
        V1[Extract projectPath] --> V2[Build ToolContext]
        V2 --> V3[TypeScript Compiler]
        V2 --> V4[Test Runner]

        V3 --> V5{Parse Errors}
        V5 --> |Matched| V6[Structured Findings]
        V5 --> |Not matched| V7[Raw Output Findings<br/>2000 chars]

        V4 --> V8{Parse Results}
        V8 --> V9[Test Findings]

        V6 --> V10[Merge All Findings]
        V7 --> V10
        V9 --> V10

        V10 --> V11{All Pass?}
        V11 --> |Yes| V12[State: verify → review]
        V11 --> |No| V13[State: verify<br/>metadata.verifyFindings]
    end

    subgraph "REVIEW Stage"
        R1[Extract files + planJson] --> R2[Build ToolContext]
        R2 --> R3[Codex Review Plugin]

        R3 --> R4[Load Generated Files]
        R4 --> R5[Build Review Prompt<br/>7 checklist items]
        R5 --> R6[Codex CLI Exec]
        R6 --> R7[Parse Review JSON]

        R7 --> R8{Errors?}
        R8 --> |Yes| R9[State: review<br/>metadata.reviewFindings]
        R8 --> |No| R10[State: review → integrate]
    end

    V13 --> |Retry| V1
    R9 --> |Retry| V1

    style V3 fill:#e1f5ff
    style V4 fill:#e1f5ff
    style R3 fill:#ffe1f5
```

## 8. Metadata Flow & Persistence

```mermaid
graph LR
    subgraph "Issue Metadata Structure"
        M[metadata]
        M --> planJson
        M --> files
        M --> generator
        M --> attempts
        M --> validationResults
        M --> verifyFindings
        M --> reviewFindings
        M --> lastError
        M --> prTitle
        M --> prBody
    end

    subgraph "Stage Updates"
        PLAN[PLAN] --> |Set| planJson
        IMPL[IMPLEMENT] --> |Set| files
        IMPL --> |Set| generator
        IMPL --> |Increment| attempts

        VERIFY[VERIFY] --> |Append| validationResults
        VERIFY --> |Set on fail| verifyFindings

        REVIEW[REVIEW] --> |Append| validationResults
        REVIEW --> |Set on fail| reviewFindings

        INTEG[INTEGRATE] --> |Set| prTitle
        INTEG --> |Set| prBody
    end

    subgraph "Persistence"
        Q[IssueQueue] --> |Save| QF[queue-state.json]
        QF --> |Load| Q

        P[Plugins] --> |Save| AF[Artifacts JSON]
        P --> |Save| VR[Validation Reports MD]
    end

    subgraph "Feedback Loop"
        verifyFindings --> |Pass to| IMPL
        reviewFindings --> |Pass to| IMPL
        attempts --> |Check| Retry{< 3?}
        Retry --> |Yes| IMPL
        Retry --> |No| FAIL[Mark FAILED]
    end

    M --> Q
    PLAN --> M
    IMPL --> M
    VERIFY --> M
    REVIEW --> M
    INTEG --> M

    style M fill:#fff3cd
    style QF fill:#d4edda
    style AF fill:#d4edda
    style VR fill:#d4edda
```

## 9. Artifact & Report Generation

```mermaid
graph TB
    subgraph "Planner Artifacts"
        PA1[Plan Generation] --> PA2{Success?}
        PA2 --> |Yes| PA3[Save JSON]
        PA3 --> PA4[.agent-loop/artifacts/<br/>issue-XXXX-plan.json]
        PA4 --> PA5[Contents:<br/>planJson, rawResponse,<br/>timestamp, model]
    end

    subgraph "Code Generator Artifacts"
        CA1[Code Generation] --> CA2{Success?}
        CA2 --> |Yes| CA3[Save JSON]
        CA3 --> CA4[.agent-loop/artifacts/<br/>issue-XXXX-codex-code.json]
        CA4 --> CA5[Contents:<br/>files, summary, notes,<br/>timestamp, model, generator]
    end

    subgraph "Validation Reports"
        VA1[Validation Complete] --> VA2[Build Report Data]
        VA2 --> VA3[Write Markdown]
        VA3 --> VA4[.agent-loop/validation-reports/<br/>issue-XXXX-validator.md]
        VA4 --> VA5[Contents:<br/>findings, metrics,<br/>suggestions, file paths]
    end

    subgraph "Review Artifacts"
        RA1[Review Complete] --> RA2[Save JSON]
        RA2 --> RA3[.agent-loop/artifacts/<br/>issue-XXXX-codex-review.json]
        RA3 --> RA4[Contents:<br/>review, findings,<br/>rawResponse, projectPath]
    end

    PA5 --> |Used in| CA1
    CA5 --> |Used in| VA1
    VA5 --> |Feedback to| CA1
    RA4 --> |Feedback to| CA1

    style PA4 fill:#d4edda
    style CA4 fill:#d4edda
    style VA4 fill:#d4edda
    style RA4 fill:#d4edda
```

## 10. Prompt Template Hierarchy

```mermaid
graph TB
    subgraph "System Prompts - Markdown Files"
        SP1[planner-system.md<br/>2.5KB]
        SP2[code-generator-system.md<br/>8.5KB]
    end

    subgraph "Planner Prompt Construction"
        PP1[System: planner-system.md] --> PP2[Combine]
        PP3[User: Issue context<br/>Title + Body] --> PP2
        PP4[Similar patterns:<br/>examples/sudoku-generator] --> PP2
        PP2 --> PP5[Full Planner Prompt]
        PP5 --> PP6[Claude API]
    end

    subgraph "Code Generator Prompt Construction"
        CP1[System: code-generator-system.md] --> CP2[Combine]
        CP3[User: Issue + Plan] --> CP2
        CP4[Reference patterns:<br/>Actual file contents] --> CP2
        CP5[Feedback:<br/>previousErrors + attemptNumber] --> CP2
        CP2 --> CP6[Full Generator Prompt]
        CP6 --> CP7[Codex CLI]
    end

    subgraph "Code Review Prompt Construction"
        RP1[System: Review checklist] --> RP2[Combine]
        RP3[Plan: acceptanceCriteria] --> RP2
        RP4[Files: Generated code] --> RP2
        RP2 --> RP5[Full Review Prompt]
        RP5 --> RP6[Codex CLI]
    end

    SP1 --> PP1
    SP2 --> CP1

    style PP6 fill:#e1f5ff
    style CP7 fill:#ffe1f5
    style RP6 fill:#ffe1f5
```

## 11. Error Handling & Retry Logic

```mermaid
graph TB
    Start[Start Stage] --> Exec[Execute Plugin]
    Exec --> Result{Success?}

    Result --> |Yes| Next[Transition to Next State]

    Result --> |No| CheckAttempts{Attempts < 3?}
    CheckAttempts --> |Yes| Retry[Increment attempts]
    CheckAttempts --> |No| Failed[Mark FAILED<br/>Store lastError]

    Retry --> Feedback[Build Feedback Context]
    Feedback --> |VERIFY failures| VF[Add verifyFindings to context]
    Feedback --> |REVIEW failures| RF[Add reviewFindings to context]

    VF --> Merge[Merge metadata:<br/>lastError + findings]
    RF --> Merge

    Merge --> Save[Save Queue State]
    Save --> Exec

    Next --> ClearError[Clear lastError]
    ClearError --> End[Complete]

    Failed --> End

    style Failed fill:#f8d7da
    style Next fill:#d4edda
    style Retry fill:#fff3cd
```

## 12. Complete File Path Structure

```mermaid
graph TB
    Root[cc_codex_bun/]

    Root --> Apps[apps/]
    Root --> Packages[packages/]
    Root --> Examples[examples/]
    Root --> AgentLoop[.agent-loop/]
    Root --> Docs[docs/]

    Apps --> AL[agent-loop/]
    AL --> ALS[src/]
    ALS --> Main[main.ts<br/>Entry point]
    ALS --> Orch[orchestrator.ts<br/>State machine]

    Packages --> Core[core/]
    Packages --> Plugins[plugins/]
    Packages --> AI[ai/]
    Packages --> Render[render/]

    Core --> Types[src/types.ts<br/>Issue, ToolPlugin, etc]

    Plugins --> PluginSrc[src/]
    PluginSrc --> Planner[planner.ts<br/>Claude planning]
    PluginSrc --> CodexGen[codex-code-generator.ts<br/>Codex code gen]
    PluginSrc --> CodexRev[codex-review.ts<br/>Codex quality review]
    PluginSrc --> TSC[typescript-compiler.ts<br/>tsc validator]
    PluginSrc --> TestRun[test-runner.ts<br/>bun test validator]
    PluginSrc --> Prompts[prompts/<br/>*.md templates]

    AI --> AISrc[src/]
    AISrc --> Claude[claude.ts<br/>Claude SDK wrapper]
    AISrc --> Codex[codex.ts<br/>Codex CLI wrapper]

    Examples --> Sudoku[sudoku-generator/<br/>Reference pattern]
    Examples --> Crossword[crossword-generator/<br/>Generated by ADLS]

    AgentLoop --> Queue[queue-state.json<br/>Persisted issue state]
    AgentLoop --> Artifacts[artifacts/<br/>plan/code/review JSON]
    AgentLoop --> Reports[validation-reports/<br/>findings MD]

    Docs --> ArchDiag[ARCHITECTURE_DIAGRAMS.md<br/>This file]
    Docs --> PerfTune[CODEX_PERFORMANCE_TUNING.md]
    Docs --> TimeoutRes[CODEX_TIMEOUT_RESOLUTION.md]

    style Main fill:#e1f5ff
    style Orch fill:#fff3cd
    style Types fill:#d4edda
    style Planner fill:#e1f5ff
    style CodexGen fill:#ffe1f5
    style CodexRev fill:#ffe1f5
    style Claude fill:#e1f5ff
    style Codex fill:#ffe1f5
```

## Legend

- 🔵 Blue: Claude AI operations
- 🔴 Pink: Codex AI operations
- 🟡 Yellow: Orchestration/coordination
- 🟢 Green: Data persistence/storage
- 🔴 Red: Error/failure states
