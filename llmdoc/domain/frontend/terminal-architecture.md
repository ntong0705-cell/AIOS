# Terminal Architecture

| **Level** | Domain |
| **Priority** | High |
| **Scope** | Frontend |
| **When to read** | Modifying terminal screen, ASCII UI, or char handling |

---

## Overview

The terminal interface consists of three layers:

| Layer | Files | Responsibility |
|-------|-------|----------------|
| Rendering | `TerminalScreen.tsx` | Grid-based character rendering |
| Content | `src/lib/data/ascii-ui.ts` | ASCII art and static content |
| Utilities | `src/lib/char-utils.ts` | Unicode wide character handling |

---

## TerminalScreen Component

**Where:** `src/components/TerminalScreen.tsx`

**Core behavior:**
- Creates a fixed grid of characters (width x height)
- Renders each cell as a positioned absolute element
- Handles mouse events for text selection
- Supports wide characters (2-column width)

**Key props:**

| Prop | Type | Description |
|------|------|-------------|
| `content` | `string` | Text to render in terminal |
| `width` | `number` | Grid width in characters |
| `height` | `number` | Grid height in characters |

---

## Wide Character Support

**Where:** `src/lib/char-utils.ts`

**Purpose:** Handle CJK characters and emoji that occupy 2 terminal columns

**Key functions:**

| Function | Purpose |
|----------|---------|
| `isWideChar(char)` | Detect if character is wide (CJK/emoji) |
| `getDisplayWidth(str)` | Calculate total display width of string |

**When to modify:**
- Adding new Unicode ranges
- Fixing character width detection

---

## ASCII UI Content

**Where:** `src/lib/data/ascii-ui.ts`

**Contents:**
- `SYSTEM_DASHBOARD` - Main terminal ASCII art
- Static UI elements and frames

**Pattern:** Export raw strings, let TerminalScreen handle rendering

---

## Data Flow

```
ascii-ui.ts → TerminalScreen.tsx → DOM grid cells
                ↑
         char-utils.ts (width calc)
```

---

## Modifying the Terminal

| Task | Files to edit |
|------|---------------|
| Change ASCII art | `src/lib/data/ascii-ui.ts` |
| Modify grid/rendering | `src/components/TerminalScreen.tsx` |
| Fix character width | `src/lib/char-utils.ts` |
| Change dimensions | `src/app/page.tsx` (props to TerminalScreen) |
