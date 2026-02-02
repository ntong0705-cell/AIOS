# Frontend Architecture

**Scope:** Frontend / UI Agents

## The Rendering Engine: `TerminalScreen`

The core of the UI is the `TerminalScreen` component (`src/components/TerminalScreen.tsx`).

### Responsibilities
1.  **Parsing:** Converts raw ASCII/ANSI strings into a structured 2D grid.
2.  **Grid Enforcement:** Applies the 1:2 aspect ratio via CSS Grid.
3.  **Wide Character Handling:** Uses `src/lib/char-utils.ts` to detect CJK/Nerd Fonts and applies `col-span-2` to ensure pixel-perfect alignment.
4.  **Interaction:** Handles rectangular selection and clipboard copying.

### Data Flow
`Server Action (src/app/actions.ts)` -> `Page (src/app/page.tsx)` -> `TerminalScreen (src/components/TerminalScreen.tsx)`

## AI Screen Generation

The screen content is dynamically generated via Server Actions:

### `generateScreenContent()` (Server Action)
- **Location**: `src/app/actions.ts`
- **Purpose**: Generates ASCII/ANSI screen content using NVIDIA's Minimax M2.1 model
- **Grid**: 30 columns x 20 rows
- **Style**: Early Mac System OS aesthetic, monochrome, no emoji
- **Output**: Extracts content from markdown code blocks returned by AI

## DevTools Panel

**Component**: `src/components/DevTools.tsx`

A floating development/debugging panel that provides:
- **Regenerate UI**: Trigger new AI-generated screen content
- **Stats Display**: Grid dimensions (30x20), character count, latency
- **Raw Output Viewer**: Toggle to view raw ASCII content
- **Collapsible**: Can be minimized to a floating button

### Props Interface
```typescript
interface DevToolsProps {
  content: string;      // Current screen content
  width: number;        // Grid width (30)
  height: number;       // Grid height (20)
  onRefresh: () => void; // Regenerate callback
  isLoading: boolean;   // Generation state
  latency?: number;     // Response time in ms
}
