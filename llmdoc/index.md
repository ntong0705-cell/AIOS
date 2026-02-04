# LLMDoc

| **Role** | Code Context Provider |
| **Usage** | Use tools, don't read |

---

## Quick Start

```bash
# Find components
npx tsx llmdoc/private/_tools/query-components.ts --search dialog

# Understand code
npx tsx llmdoc/private/_tools/codegen-pseudo.ts src/components/ui/button.tsx

# Find APIs
npx tsx llmdoc/private/_tools/query-api.ts --list
```

---

## Decision Checklist

- [ ] Need component? → `query-components.ts`
- [ ] Need API info? → `query-api.ts`
- [ ] Need to understand code? → `codegen-pseudo.ts`

---

## Tools Reference

| Tool | Purpose |
|------|---------|
| `private/_tools/query-components.ts` | Find and inspect components |
| `private/_tools/query-api.ts` | Find and inspect API routes |
| `private/_tools/codegen-pseudo.ts` | Generate pseudo code from source |
| `private/_tools/generate-index.ts` | Update machine-readable indexes (Manager only) |
| `private/_tools/script-analytics.ts` | Script usage analytics (Manager only) |

---

## Component Priority

1. `ui/` - shadcn/ui primitives
2. `ai-elements/` - AI-specific components
3. **Assembly** - Compose existing
4. **New** - Last resort

---

## Documentation

| File | Purpose |
|------|---------|
| `AGENT.md` | How to use LLMDoc (read first) |
| `_prompts/task-router.md` | Task routing decisions |
| `_prompts/component-check.md` | Component checklist |

---

## Feedback 📝

工具使用遇到问题？提交反馈：

```bash
npx tsx llmdoc/private/_tools/submit-feedback.ts --interactive
```

---

## ⚠️ Access Control

**DO NOT access `llmdoc/private/` directory.**

- Contents: Manager-only tools and prompts
- Purpose: LLMDoc system maintenance
- Your scope: Use public tools only (`_tools/` has been moved to `private/_tools/`)

---

> **Don't read docs. Use tools.**
>
> See `AGENT.md` for detailed usage.
