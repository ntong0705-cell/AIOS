# Frontend Architecture

**Scope:** Frontend / UI Agents

## The Rendering Engine: `TerminalScreen`

The core of the UI is the `TerminalScreen` component (`src/components/TerminalScreen.tsx`).

### Responsibilities

1.  **Parsing:** Converts raw ASCII/ANSI strings into a structured 2D grid.
2.  **Grid Enforcement:** Applies the 1:2 aspect ratio via CSS Grid.
3.  **Wide Character Handling:** Uses `src/lib/char-utils.ts` to detect CJK/Nerd Fonts and applies `col-span-2` to ensure pixel-perfect alignment.
4.  **Interaction:** Handles rectangular selection and clipboard copying.
5.  **Focus Management:** Selection only activates when clicking inside terminal; clicking outside clears selection.

### Data Flow

`Server Action (src/app/actions.ts)` -> `Page (src/app/page.tsx)` -> `TerminalScreen (src/components/TerminalScreen.tsx)`

## AI Screen Generation

The screen content is dynamically generated via Server Actions:

### `generateScreenContent()` (Server Action)

- **Location**: `src/app/actions.ts`
- **Prompts**: `src/content/prompts.ts` exports `SYSTEM_PROMPT` and `USER_PROMPT`
- **Purpose**: Generates ASCII/ANSI screen content using NVIDIA's Minimax M2.1 model
- **Parameters**:
  - `existingMessages?: ModelMessage[]` - Optional conversation history
  - `customSystemPrompt?: string` - Optional custom system prompt (defaults to `SYSTEM_PROMPT`)
- **Returns**: `ScreenResponse` with `content` (string) and `messages` (ModelMessage[])
- **Grid**: 30 columns x 20 rows
- **Style**: Early Mac System OS aesthetic, monochrome, no emoji
- **Output**: Extracts content from markdown code blocks returned by AI

### `saveSystemPrompt()` (Server Action)

- **Location**: `src/app/actions.ts`
- **Purpose**: Persists edited system prompt to `src/content/prompts.ts` file
- **Parameters**: `newPrompt: string` - The new system prompt content
- **Returns**: `{ success: true }`
- **Usage**: Called when editing system prompt in ContextModule to sync changes to codebase

## DevTools Panel

**Location**: `src/components/devtools/`

A modular development/debugging panel (fixed right sidebar, adjustable width) with sidebar navigation:

### Architecture

```
devtools/
├── index.tsx           # Main DevTools container, sidebar, resize handle
├── ContextModule.tsx   # 对话流 - conversation history, system prompt editor, snapshots
└── LayoutModule.tsx    # 预设库 - layout templates
```

### Tabs

| Tab | Module | Purpose |
|-----|--------|---------|
| **对话流** | `ContextModule` | Conversation history, system prompt editor, snapshots, JSON edit mode |
| **预设库** | `LayoutModule` | Built-in layout templates (file browser, window stack, etc.) |
| **缓存区** | (inline) | Raw ASCII output viewer |
| **内核配置** | (inline) | Grid overlay toggle, grid stats (30x20), latency |

### Features

- **Resizable panel**: Drag left edge to resize (200px - 1200px)
- **Sidebar navigation**: Icon-based tab switching
- **Grid overlay**: Toggle visual grid in Env tab
- **Cell hover info**: Displays row:col and character under cursor
- **Snapshot system**: Save/load conversation states with system prompt (localStorage)
- **System Prompt Editor**: In-place editing of system prompt with file sync via `saveSystemPrompt()` Server Action
- **Message editing**: Click pencil icon to edit any message inline

### Props Interface

```typescript
interface DevToolsProps {
  content: string;           // Current screen content
  messages: UIMessage[];     // Conversation history
  setMessages: (msgs: UIMessage[] | ((prev: UIMessage[]) => UIMessage[])) => void; // Update messages
  systemPrompt: string;      // Current system prompt
  setSystemPrompt: (prompt: string | ((prev: string) => string)) => void; // Update system prompt
  width: number;             // Grid width (30)
  height: number;            // Grid height (20)
  onRefresh: () => void;     // Regenerate callback
  onSendMessage: (text: string, role?: string) => void; // Send message
  isLoading: boolean;        // Generation state
  latency?: number;          // Response time in ms
  showGrid: boolean;         // Grid overlay state
  onToggleGrid: () => void;  // Toggle grid callback
  hoveredCell: { char: string; r: number; c: number; span: number } | null;
}
```

## ChatMessage Component

**Component**: `src/components/ChatMessage.tsx`

Displays individual chat messages in the DevTools Messages tab with Markdown rendering:

- **Role indicators**: Left border color (User=blue, Assistant=dark, System=gray)
- **Markdown rendering**: Uses `react-markdown` with `remark-gfm` for tables, code blocks
- **Thinking chain**: Collapsible "TRACE" section for `<think>` blocks
- **Custom components**: H1-H3 rendered as styled divs, code blocks with border styling

### Props Interface

```typescript
interface ChatMessageProps {
  message: UIMessage; // Message from ai-sdk (UIMessage type)
  className?: string;
}
```
