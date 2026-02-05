[META]
id = "task_{ts}"
type = "spec"

[OBJ]
goal = "..."
ctx = "..."

[OPS]
steps = [
    {
        "seq": 1,
        "act": "WRITE | EXEC | DEL | READ",
        "tgt": "path/to/target",
        "val": """
            Logic or Content details.
        """,
        "exp": "Verification condition"
    }
]

[LIMITS]
deny = [".agents/.private", "core.md"]
style = "..."

[OUT]
items = ["modified_files", "report_file"]
