# File Naming Standards

**Level**: Implementation Guide
**Priority**: Medium
**When to read**: Creating new files, renaming files, organizing directory structure.

---

## Quick Reference

| Location             | Convention | Pattern         | Example                  |
| -------------------- | ---------- | --------------- | ------------------------ |
| `src/components/ui/` | kebab-case | `*.tsx`         | `scroll-area.tsx`        |
| `src/components/`    | PascalCase | `*.tsx`         | `TerminalScreen.tsx`     |
| `src/app/`           | camelCase  | `*.ts`, `*.tsx` | `actions.ts`, `page.tsx` |
| `src/hooks/`         | camelCase  | `use-*.ts`      | `use-mobile.ts`          |
| `src/lib/`           | camelCase  | `*.ts`          | `char-utils.ts`          |
| `src/content/`       | camelCase  | `*.ts`          | `prompts.ts`             |

---

## Rules

### Components

```
src/components/ui/     → kebab-case (shadcn/ui standard)
src/components/        → PascalCase (custom components)
```

- `alert-dialog.tsx` ✓ (base UI)
- `TerminalScreen.tsx` ✓ (custom component)
- `terminal-screen.tsx` ✗ (wrong convention for custom)
- `DevTools.tsx` ✓ (custom component)

### Utilities & Hooks

```
src/lib/     → camelCase
camelCase.ts
```

- `utils.ts` ✓
- `char-utils.ts` ✓
- `use-mobile.ts` ✓ (hooks use `use-` prefix)

### Content Files

```
src/content/     → camelCase
```

- `prompts.ts` ✓
- `system-data.ts` ✓

---

## Anti-patterns

| Bad                | Why                 | Good                 |
| ------------------ | ------------------- | -------------------- |
| `my_Component.tsx` | Mixed case          | `MyComponent.tsx`    |
| `dev-tools.tsx`    | PascalCase location | `DevTools.tsx`       |
| `gen.tsx`          | Abbreviation        | `generateContent.ts` |
| `class.tsx`        | Reserved word       | `classNames.ts`      |
