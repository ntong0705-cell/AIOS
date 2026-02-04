# LLMDoc Agent Guide

| **Role** | LLMDoc User |
| **Mission** | Max context, min tokens |
| **When to read** | Before using LLMDoc |

---

## Golden Rule

> **Don't read docs. Use tools.**

Old way: Read index → Find doc → Read doc → Understand code (4 steps, many tokens)
New way: Run tool → Get answer (1 step, few tokens)

---

## ⚠️ Important: Scope Boundary

**You are a Dev Agent. Do NOT access:**

- `llmdoc/private/` - Manager-only directory
- Tool source code in `llmdoc/private/_tools/`
- Internal prompts in `llmdoc/private/`

**Your interface:**
- Run tools via `npx tsx llmdoc/private/_tools/*.ts` (commands provided below)
- Read public docs: `index.md`, `AGENT.md`, `_prompts/`
- Never read tool implementation details

---

## Your Toolbox

| When you need... | Use... | Instead of reading... |
|------------------|--------|----------------------|
| Find component | `private/_tools/query-components.ts` | component-guide.md |
| Find API route | `private/_tools/query-api.ts` | api-guide.md |
| Understand code | `private/_tools/codegen-pseudo.ts` | Source code |
| Check patterns | `_prompts/*.md` | Standards docs |

---

## Quick Commands

```bash
# List all components
npx tsx llmdoc/private/_tools/query-components.ts --list

# Search for a component
npx tsx llmdoc/private/_tools/query-components.ts --search dialog

# Get component details
npx tsx llmdoc/private/_tools/query-components.ts --info Button

# Generate pseudo code
npx tsx llmdoc/private/_tools/codegen-pseudo.ts src/components/ui/button.tsx
npx tsx llmdoc/private/_tools/codegen-pseudo.ts --component Button

# List API routes
npx tsx llmdoc/private/_tools/query-api.ts --list

# Get route details
npx tsx llmdoc/private/_tools/query-api.ts --route /api/chat

# Regenerate indexes
npx tsx llmdoc/private/_tools/generate-index.ts
```

---

## Decision Tree

```
Need component?
  ├─ Yes → query-components.ts --search <keyword>
  └─ No

Need API info?
  ├─ Yes → query-api.ts --list or --route <path>
  └─ No

Need to understand code?
  ├─ Yes → codegen-pseudo.ts <file>
  └─ No → Read code directly
```

---

## Component Selection Priority

```
1. ui/          (shadcn/ui primitives)
2. ai-elements/ (AI-specific components)
3. Assembly     (Compose existing)
4. New          (Last resort - document why)
```

---

## File Locations

| What | Where |
|------|-------|
| Tools | `llmdoc/_tools/` |
| Indexes | `llmdoc/_index/` |
| Prompts | `llmdoc/_prompts/` |
| This guide | `llmdoc/AGENT.md` |
| Entry point | `llmdoc/index.md` |

---

## Tips

1. **Always use tools first** - They're faster than reading
2. **Pseudo code saves tokens** - 50%+ reduction vs source
3. **Check indexes** - Machine-readable, always up-to-date
4. **Assembly > New** - Compose before creating

---

## Emergency: Tool Not Working?

Read the source code directly:
- UI components: `src/components/ui/`
- AI elements: `src/components/ai-elements/`
- API routes: `src/app/api/**/route.ts`
