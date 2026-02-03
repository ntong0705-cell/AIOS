# Global Standards

| **Level** | Core Standard |
| **Priority** | High |
| **Scope** | Global |

---

## Component Focus

- **Atomic Responsibility:** One component, one job.
- **Explicit Boundaries:** Mark interactive/client components explicitly.

## Library-First Development

**Principle:** Reuse over Reinvention.

Before implementing a custom solution:

1.  **Check existing dependencies**
2.  **Use established libraries** for standard patterns
3.  **Extend, don't duplicate** — Wrap existing rather than rebuilding

**Rationale:** Mature libraries provide accessibility, keyboard navigation, and tested behavior out of the box.

## Data Validation

**Principle:** Schema-first validation with type inference.

All data structures should be validated at boundaries:

1.  **Define schemas** in a centralized location (e.g., `src/lib/schemas.ts`)
2.  **Infer types** from schemas
3.  **Validate at boundaries** — API responses, user inputs, external data
4.  **Fail-fast vs graceful** — Choose appropriate validation strategy

---

## Project-Specific Standards

| Aspect | Convention | Location |
|--------|------------|----------|
| Styling | Tailwind CSS v4 (CSS-first) | `src/app/globals.css` |
| Components | shadcn/ui + Radix UI | `src/components/ui/` |
| Font | Maple Mono NF CN (ZeoSeven CDN) | `src/app/layout.tsx` |
| State | React useState/useReducer | Component-level |
| API | Vercel AI SDK + NVIDIA API | `src/app/api/chat/route.ts` |

### Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| Components | PascalCase | `TerminalScreen.tsx` |
| UI Components | kebab-case | `button.tsx`, `alert-dialog.tsx` |
| Utilities | camelCase | `char-utils.ts`, `cn()` |
| Constants | UPPER_SNAKE_CASE | `TERMINAL_FONT_FAMILY` |

### File Organization

```
src/
  app/              # Next.js App Router
  components/       # React components
    ui/             # shadcn/ui base components
  lib/              # Utilities
    data/           # Static data (ASCII art, messages)
```
