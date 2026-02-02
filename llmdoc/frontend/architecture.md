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
- **Prompts**: `src/content/prompts.ts` exports `SYSTEM_PROMPT` and `USER_PROMPT`
- **Purpose**: Generates ASCII/ANSI screen content using NVIDIA's Minimax M2.1 model
- **Parameters**: `existingMessages?: ModelMessage[]` - Optional conversation history for continuing dialogue
- **Returns**: `ScreenResponse` with `content` (string) and `messages` (ModelMessage[])
- **Grid**: 30 columns x 20 rows
- **Style**: Early Mac System OS aesthetic, monochrome, no emoji
- **Output**: Extracts content from markdown code blocks returned by AI

## DevTools Panel

**Component**: `src/components/DevTools.tsx`

A floating development/debugging panel (400x500px, bottom-right) with tabbed interface:

### Tabs

1.  **Messages**: Displays conversation history
    - Uses `ChatMessage` component for each message
    - Shows system prompt, user prompt, and AI response
    - **Chat Input**: Auto-sizing textarea with InputGroup, Enter to send, Shift+Enter for newline

2.  **Env**: Control and status panel
    - **Regenerate_UI**: Button to trigger new content generation
    - **State Grid**: Displays grid dimensions (30x20) and buffer size
    - Latency display in header

3.  **Payload**: Raw content viewer
    - Scrollable view of raw ASCII output
    - Uses `ScrollArea` component

### Conversation Support

The DevTools panel supports interactive conversations with the AI:

- **onSendMessage**: Callback prop for sending user messages
- Messages are appended to conversation history
- AI responds with updated screen content based on full context

### Props Interface

```typescript
interface DevToolsProps {
  content: string; // Current screen content
  messages: ModelMessage[]; // Conversation history
  width: number; // Grid width (30)
  height: number; // Grid height (20)
  onRefresh: () => void; // Regenerate callback
  onSendMessage: (text: string) => void; // Send user message callback
  isLoading: boolean; // Generation state
  latency?: number; // Response time in ms
}
```

## ChatMessage Component

**Component**: `src/components/ChatMessage.tsx`

Displays individual chat messages in the DevTools Messages tab:

- **Role indicators**: User (blue), Assistant (dark), System (red)
- **Avatar icons**: Uses `Avatar` component with Lucide icons (User, Bot, Cpu)
- **Styling**: Monospace font, role-based colors, uppercase role labels

### Props Interface

```typescript
interface ChatMessageProps {
  message: ModelMessage; // Message from ai-sdk
  className?: string;
}
```
