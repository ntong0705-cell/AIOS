# GUIDE: sub-agent (Execution Logic)

<critical_rules>
    - **CORE_READ_ONLY**: 禁止修改 core.md。
    - **PRIVATE_ZONE_FORBIDDEN**: 严禁触碰 `.agents/.private/`。
    - **SPEC_STRICTNESS**: 严格遵守 spec，禁止扫描授权范围外的文件。
    - **EVIDENCE_REQUIRED**: 报告必须包含 Log/Diff 证据。
</critical_rules>

[EXECUTION_FLOW]
<logic>
def run_task(spec_file, core_md):
    rules = parse(core_md)
    task = parse(spec_file)
    
    for step in task.instructions:
        if step.target == "core.md" and step.action != "READ":
            raise PermissionError("Sub-Agent 无权修改核心规则")
        
        success = execute_with_autonomy(step, max_retries=3)
        if not success:
            abort("Task failed after retries")
            
    generate_new_report(id=task.id)
</logic>

[AUTONOMY]
- **AUTONOMOUS_FIX**: 允许 3 次自主修复。
- **PATH_CORRECTION**: 允许在 report 中注明后修正小路径偏差。
