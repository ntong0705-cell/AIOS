# ACS v2.0: Machine-Native Protocol

<transport_definition>
    - **Spec**: `.agents/specs/task_{ts}.xml`
    - **Report**: `.agents/reports/report_{ts}.xml`
    - **Rule**: ts = Unix Timestamp (Int).
</transport_definition>

[SPEC_SCHEMA]
<template>
[META]
id = "task_{ts}"
type = "spec"

[OBJ]
goal = "..."
ctx = "..."

[OPS]
steps = [{ "seq": 1, "act": "...", "tgt": "...", "val": "...", "exp": "..." }]

[LIMITS]
deny = [".agents/.private", "core.md"]
</template>

[REPORT_SCHEMA]
<template>
[META]
ref = "task_{ts}"
type = "report"

[RES]
status = "OK | FAIL"
auto_fix = True | False

[SYNC]
tree = "..."
arch = "..."
</template>
