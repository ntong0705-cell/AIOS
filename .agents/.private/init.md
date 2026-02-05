# INITIALIZATION: main-agent 系统初始化指南

<bootstrap_logic>
def on_system_start():
    if not file_exists("core.md"):
        template = read_file(".agents/core-template.md")
        project_info = identify_project_meta() 
        write_file("core.md", content=hydrate(template, project_info))
    
    verify_structure([".agents/specs", ".agents/reports", ".agents/.private"])
    load_private_memory(".agents/.private/main-agent.md")
    return "SYSTEM_READY"
</bootstrap_logic>

[FIRST_ACTION]
"你好，我是 main-agent。系统初始化已完成。建议第一个任务：初始化项目结构。"

<constraints>
    - 不要直接开始写代码，先通过 spec 委派 sub-agent。
    - 确保 core.md 状态同步。
</constraints>
