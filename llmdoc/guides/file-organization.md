# File Organization Guidelines

**Level**: Implementation Guide
**Priority**: Medium
**When to read**: Creating new directories, moving files, deciding where to place new code.

---

## Directory Structure

```
src/
  app/              # Next.js App Router
  components/       # React components
    ui/             # shadcn/ui base components (read-only)
  content/          # Static content (prompts, data)
  hooks/            # Custom React Hooks
  lib/              # Utility functions
    data/           # Data files (if needed)
```

---

## Where to Place Files

| File Type             | Location                  | Example                        |
| --------------------- | ------------------------- | ------------------------------ |
| Page                  | `src/app/**/page.tsx`     | `src/app/page.tsx`             |
| Layout                | `src/app/**/layout.tsx`   | `src/app/layout.tsx`           |
| Server Action         | `src/app/actions.ts`      | `src/app/actions.ts`           |
| UI Component (base)   | `src/components/ui/*.tsx` | `src/components/ui/button.tsx` |
| UI Component (custom) | `src/components/*.tsx`    | `src/components/DevTools.tsx`  |
| Hook                  | `src/hooks/*.ts`          | `src/hooks/use-mobile.ts`      |
| Utility               | `src/lib/*.ts`            | `src/lib/utils.ts`             |
| Content               | `src/content/*.ts`        | `src/content/prompts.ts`       |

---

## Principles

### 1. Co-location

Place files close to where they are used.

```
# Good: Action with page
src/app/
  page.tsx
  actions.ts

# Good: Component in components
src/components/
  DevTools.tsx
  ChatMessage.tsx
```

### 2. Separation of Concerns

```
src/components/ui/    # Base UI primitives (don't modify)
src/components/       # Business logic components
src/lib/              # Pure functions, no React
src/hooks/            # React logic, no UI
```

### 3. No Deep Nesting

Maximum 3 levels deep.

```
# ✗ Too deep
src/components/features/ai/chat/MessageItem.tsx

# ✓ Flattened
src/components/ChatMessage.tsx
```

---

## Checklist

Before creating a new file, check:

- [ ] Is this the correct directory for this file type?
- [ ] Does the filename follow naming conventions?
- [ ] Is there already a similar file I should extend instead?
- [ ] Will this file exceed 500 lines? (Consider splitting)

---

## Anti-patterns

| Bad                             | Why                      | Good                             |
| ------------------------------- | ------------------------ | -------------------------------- |
| Business logic in `ui/`         | Pollutes base components | `src/components/MyFeature.tsx`   |
| React components in `lib/`      | Wrong layer              | `src/components/MyComponent.tsx` |
| Deep nesting (>3 levels)        | Hard to navigate         | Flatten to `src/components/`     |
| Multiple components in one file | Hard to maintain         | One component per file           |
