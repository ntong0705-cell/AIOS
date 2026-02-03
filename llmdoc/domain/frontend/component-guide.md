# Frontend Component Guide

| **Level** | Domain |
| **Priority** | High |
| **Scope** | Frontend |
| **When to read** | Working on UI components |

---

## Component Philosophy

### Composability

Components are building blocks, not black boxes. You combine small, focused pieces to create exactly what you need.

```tsx
// ✅ Good: Composable structure
<Message from="assistant">
  <MessageContent>
    <MessageResponse>{text}</MessageResponse>
  </MessageContent>
  <MessageActions>
    <MessageAction label="Copy" onClick={handleCopy}>
      <CopyIcon />
    </MessageAction>
  </MessageActions>
</Message>
```

| Benefit | Description |
|---------|-------------|
| **Flexibility** | Add, remove, or rearrange pieces |
| **Control** | Style and configure each part independently |
| **Clarity** | Understand exactly what renders |

### Simplicity

Do one thing well. Components have a clear purpose and minimal API surface.

| Avoid | Why |
|-------|-----|
| Unnecessary props and options | Increases complexity |
| Complex configuration objects | Hard to type and validate |
| Hidden behavior | Unexpected side effects |

**Rule:** When in doubt, leave it out. You can always extend components in your codebase.

### Accessibility

Every component follows accessibility best practices:

- Semantic HTML elements
- Proper ARIA attributes
- Keyboard navigation
- Screen reader support
- Sufficient color contrast

> Accessibility isn't an afterthought—it's built into component architecture from the start.

### Performance

Components are optimized for real-world applications:

| Technique | Purpose |
|-----------|---------|
| Minimal re-renders | Efficient updates during streaming |
| Efficient DOM updates | Direct manipulation where needed |
| Tree-shakeable exports | Only include what you use |
| No runtime CSS-in-JS | Zero runtime overhead |

### Developer Experience

Building interfaces should feel natural:

| Principle | Implementation |
|-----------|----------------|
| Familiar patterns | Standard React props and hooks |
| TypeScript first | Full type safety and autocomplete |
| Good defaults | Works out of the box |
| Full control | Customize when needed |

### shadcn/ui Foundation

This codebase builds on shadcn/ui conventions:

- Components live in your codebase (`src/components/ui/`)
- CSS variables for theming (`globals.css`)
- Tailwind CSS for styling
- Copy-paste friendly

---

## Component Architecture

### Naming Conventions

| Type | Convention | Location |
|------|------------|----------|
| Page components | PascalCase | `src/app/**/page.tsx` |
| Shared components | PascalCase | `src/components/` |
| UI primitives | kebab-case | `src/components/ui/` |
| Client components | PascalCase + `"use client"` | Anywhere |

### Key Components

| Component | Purpose | Location |
|-----------|---------|----------|
| `TerminalScreen` | Interactive ASCII terminal grid | `src/components/TerminalScreen.tsx` |
| `DevCard` | Developer info display | `src/components/DevCard.tsx` |

---

## TerminalScreen Architecture

**What:** Grid-based ASCII terminal renderer with selection support

**Where:** `src/components/TerminalScreen.tsx`

**Key Features:**
- Fixed-width x height character grid
- Wide character support (CJK/emoji) via `src/lib/char-utils.ts`
- Mouse drag selection with visual highlighting
- Clipboard copy support

**When to modify:**
- Changing terminal dimensions or layout
- Adding new interaction modes
- Modifying selection behavior

---

## Styling Guidelines

### Tailwind v4 Configuration

**Where:** `src/app/globals.css`

**Key patterns:**
- CSS-first configuration with `@theme inline`
- OKLCH color space with CSS variables
- `rounded-none` for retro terminal aesthetic

### Color Usage

| Purpose | Class | Notes |
|---------|-------|-------|
| Terminal background | `bg-black` | Pure black for contrast |
| Terminal text | `text-green-500` | Classic terminal green |
| Borders | `border-green-500/30` | Subtle green tint |

---

## Adding New Components

1. Check `src/components/ui/` for existing shadcn/ui primitives
2. Create in appropriate location:
   - Shared: `src/components/ComponentName.tsx`
   - UI primitive: `src/components/ui/component-name.tsx`
3. Use `"use client"` directive for interactive components
4. Follow existing patterns for props and styling
