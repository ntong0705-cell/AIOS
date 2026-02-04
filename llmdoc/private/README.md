# LLMDoc Manager Private Directory

| **Role** | LLMDoc Manager Only |
| **Access** | Restricted |
| **Purpose** | System maintenance and optimization |

---

## ⚠️ Access Control

**This directory is for LLMDoc Manager Agent only.**

Dev Agents:
- ❌ DO NOT read files in this directory
- ❌ DO NOT modify files in this directory
- ✅ Use tools via `npx tsx llmdoc/private/_tools/*.ts`

---

## Directory Structure

```
llmdoc/private/
├── README.md              # This file
├── MANAGER_PROMPT.md      # Manager Agent prompt
├── _tools/                # Implementation (not for Dev Agents)
│   ├── query-components.ts
│   ├── query-api.ts
│   ├── codegen-pseudo.ts
│   └── generate-index.ts
└── _archive/              # Old versions (if needed)
```

---

## Manager Responsibilities

1. **Index Maintenance**
   - Run `generate-index.ts` when code changes
   - Ensure `_index/*.json` stays synchronized

2. **Tool Optimization**
   - Improve output quality based on Dev Agent feedback
   - Fix bugs and performance issues

3. **System Monitoring**
   - Weekly audits
   - Performance benchmarks
   - Dev Agent satisfaction tracking

---

## Dev Agent Interface

Dev Agents interact with the system through:

| Command | Purpose |
|---------|---------|
| `npx tsx llmdoc/private/_tools/query-components.ts` | Find components |
| `npx tsx llmdoc/private/_tools/query-api.ts` | Find APIs |
| `npx tsx llmdoc/private/_tools/codegen-pseudo.ts` | Generate pseudo code |

They do NOT read tool source code.

---

## Separation of Concerns

| Aspect | Dev Agent | Manager Agent |
|--------|-----------|---------------|
| **Reads** | `index.md`, `AGENT.md`, `_prompts/` | `private/`, `_index/`, `_tools/` |
| **Modifies** | Business code | Tools and indexes |
| **Runs** | Tool commands | Index generation, audits |
| **Focus** | Feature development | System maintenance |

---

> **Remember**: Physical isolation ensures clear boundaries. Dev Agents use tools; Manager Agents maintain them.
