# File Conventions

| **Level** | Guide |
| **Priority** | Medium |
| **Scope** | Global |
| **When to read** | Unsure where to put a file or what to name it |

---

## Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| React components | PascalCase | `TerminalScreen.tsx` |
| UI components | kebab-case | `alert-dialog.tsx` |
| Utility files | camelCase | `char-utils.ts` |
| Constants | UPPER_SNAKE_CASE | `TERMINAL_FONT_FAMILY` |
| Hooks | camelCase with `use` prefix | `useTerminal.ts` |

---

## Directory Structure

```
src/
  app/                    # Next.js App Router
    api/                  # API routes
    page.tsx              # Root page
    layout.tsx            # Root layout
    globals.css           # Global styles + Tailwind config

  components/             # React components
    ui/                   # shadcn/ui primitives (kebab-case)
    *.tsx                 # Shared components (PascalCase)

  lib/                    # Utilities and data
    utils.ts              # cn() and helpers
    char-utils.ts         # Unicode handling
    constants.ts          # Global constants
    data/                 # Static data
      ascii-ui.ts         # ASCII art content
      metadata.ts         # App metadata
      system-messages.ts  # System monitor data
```

---

## Where to Put Files

| What you're adding | Put it here |
|-------------------|-------------|
| New page | `src/app/<route>/page.tsx` |
| Shared component | `src/components/ComponentName.tsx` |
| UI primitive | `src/components/ui/component-name.tsx` |
| API endpoint | `src/app/api/<endpoint>/route.ts` |
| Static data | `src/lib/data/<name>.ts` |
| Utility function | `src/lib/<name>.ts` |
