# Implementation Guides

**Level**: Implementation Reference
**Scope**: On-demand reading

---

## When to Use These Guides

Don't read all at once. Open only when you need to:

| Guide                                          | Open When                    | Question It Answers                  |
| ---------------------------------------------- | ---------------------------- | ------------------------------------ |
| [file-naming.md](./file-naming.md)             | Creating/renaming files      | "What should I name this file?"      |
| [parameter-naming.md](./parameter-naming.md)   | Writing functions/interfaces | "How do I name this parameter/prop?" |
| [file-organization.md](./file-organization.md) | Deciding where to place code | "Where should I put this file?"      |

---

## Quick Answers

**File naming by location:**

- `components/ui/` → `kebab-case.tsx`
- `components/` → `PascalCase.tsx`
- `app/`, `lib/`, `hooks/` → `camelCase.ts`

**Parameter naming:**

- Variables: `camelCase`
- Constants: `UPPER_SNAKE_CASE`
- Booleans: `isLoading`, `hasError`
- Callbacks: `onAction`, `handleSubmit`

---

[← Back to Root](../index.md)
