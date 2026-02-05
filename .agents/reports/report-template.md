[META]
ref = "task_{ts}"
type = "report"

[RES]
status = "OK | FAIL"
auto_fix = False
msg = "Brief outcome summary"

[LOGS]
diff = {
    "path/to/file": "Brief description"
}
evid = """
    Execution evidence / Logs
"""

[SYNC]
tree = "..."
arch = "..."
core_update = "Suggestions for core.md"
