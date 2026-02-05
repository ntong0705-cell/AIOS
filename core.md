# PROJECT_CORE: 统一规则与公告板 (Hydrated)

<authority>
    - **OWNER**: main-agent (唯一写权限)
    - **READERS**: user, main-agent, sub-agent
</authority>

<storage_policy>
    - **IMMUTABLE**: 任务单与报告严禁覆盖，必须新增。
    - **NAMING**: `task_{ts}` | `report_{ts}`
</storage_policy>

## [1. META]
- **NAME**: AIOS
- **STAGE**: Stabilizing Core (Post-Survey)
- **STACK**: Next.js, React, TypeScript, Vercel AI SDK, LangChain/LangGraph, Tailwind CSS, shadcn/ui, Ink (for CLI)
- **CRITICAL_ISSUES**:
    - [P1] Renderer using `ink-testing-library` for production snapshots. (Pending replacement with native Ink output capture)

## [2. TREE_SNAP]
- .agents/
    - specs/
        - task_000_survey.md
        - task_003_restyling.md
        - task_004_agent_refinement.md
        - task_005_parser_fix.md
    - reports/
        - report_000_survey.md
        - report_004_agent.md
        - report_005_parser_fix.md
    - .private/
- core.md
- src/
    - aios/
        - kernel/ (LangGraph runtime)
            - providers/ (LLM Abstraction)
            - tools/ (System Tools)
        - renderer/ (Ink components & engine)
        - bridge/ (I/O, CLI input/output)
        - protocol/ (Zod schemas)
    - app/
    - components/
    - lib/

## [3. PROTOCOL]
<logic>
def flow():
    main.emit("specs/task_{ts}.xml")
    sub.react()
    sub.report("reports/report_{ts}.xml")
    main.sync()
</logic>