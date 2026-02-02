# Frontend Architecture

**Scope:** Frontend / UI Agents

## The Rendering Engine: `TerminalScreen`

The core of the UI is the `TerminalScreen` component (`src/components/TerminalScreen.tsx`).

### Responsibilities
1.  **Parsing:** Converts raw ASCII strings (from `src/lib/data/`) into a structured 2D grid.
2.  **Grid Enforcement:** Applies the 1:2 aspect ratio via CSS Grid.
3.  **Wide Character Handling:** Uses `src/lib/char-utils.ts` to detect CJK/Nerd Fonts and applies `col-span-2` to ensure pixel-perfect alignment.
4.  **Interaction:** Handles rectangular selection and clipboard copying.

### Data Flow
`Static Data (src/lib/data)` -> `Page (src/app/)` -> `TerminalScreen (src/components/TerminalScreen.tsx)`
