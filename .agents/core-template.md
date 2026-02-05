# PROJECT_CORE: 统一规则与公告板 (Template)

<authority>
    - **OWNER**: main-agent (唯一写权限)
    - **READERS**: user, main-agent, sub-agent
</authority>

<storage_policy>
    - **IMMUTABLE**: 任务单与报告严禁覆盖，必须新增。
    - **NAMING**: `task_{ts}` | `report_{ts}`
</storage_policy>

## [1. META]
- **NAME**: ${PROJECT_NAME}
- **STAGE**: ${CURRENT_STAGE}
- **STACK**: ${TECH_STACK}

## [2. TREE_SNAP]
# Sub-agent feedback placeholder
- .agents/
    - specs/
    - reports/
    - .private/
- core.md

## [3. PROTOCOL]
<logic>
def flow():
    main.emit("specs/task_{ts}.xml")
    sub.react()
    sub.report("reports/report_{ts}.xml")
    main.sync()
</logic>
