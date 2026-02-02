# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Next.js 16 project with an AIOS (AI Operating System) terminal interface theme. It features a retro ASCII-art dashboard UI with interactive terminal screen components.

## Common Commands

```bash
# Development server
npm run dev

# Build for production
npm run build

# Start production server
npm run start

# Lint with ESLint
npm run lint

# Find unused code/dependencies
npm run knip
```

## Architecture

### Tech Stack

- **Framework**: Next.js 16 with App Router
- **React**: v19 with Server Components by default
- **Styling**: Tailwind CSS v4 with CSS-first configuration
- **UI Components**: shadcn/ui + Radix UI primitives + Base UI
- **AI Integration**: `@ai-sdk/openai` with NVIDIA API (Minimax M2.1 model)
- **Font**: Maple Mono NF CN (Chinese monospace font from ZeoSeven)

### Key Directories

```
src/
  app/
    actions.ts             # Server Actions for AI screen generation
    page.tsx               # Main page with terminal dashboard
    layout.tsx             # Root layout with font loading
    globals.css            # Tailwind v4 CSS configuration

  components/
    TerminalScreen.tsx     # Interactive ASCII terminal grid component (PascalCase)
    DevTools.tsx           # Floating dev tools panel with tabs (Messages/Env/Payload)
    ChatMessage.tsx        # Chat message display component for DevTools
    ui/                    # shadcn/ui base components (kebab-case: button, alert-dialog, etc.)

  content/
    prompts.ts             # System and user prompts for AI generation

  hooks/
    use-mobile.ts          # Mobile breakpoint detection hook

  lib/
    utils.ts               # cn() utility for Tailwind classes
    char-utils.ts          # Unicode wide character detection (CJK/emoji)
    constants.ts           # TERMINAL_FONT_FAMILY and other constants
```

### Terminal Screen Architecture

The `TerminalScreen` component (`src/components/TerminalScreen.tsx`) is the core interactive element:

- **Grid-based rendering**: Creates a fixed-width x height grid of characters
- **Wide character support**: Uses `src/lib/char-utils.ts` to handle CJK characters and emoji that occupy 2 columns
- **Selection system**: Mouse drag to select text, with visual highlighting
- **Copy support**: Selected content can be copied to clipboard with proper formatting

### AI Screen Generation

The app uses Next.js Server Actions (`src/app/actions.ts`) for AI-powered screen generation:

- **Function**: `generateScreenContent(existingMessages?)` - Returns `ScreenResponse` with content and message history. Supports conversation continuation when `existingMessages` is provided
- **Prompts**: Defined in `src/content/prompts.ts` (`SYSTEM_PROMPT`, `USER_PROMPT`)
- **Model**: Minimax M2.1 via NVIDIA's API endpoint (`integrate.api.nvidia.com`)
- **Grid System**: 30x20 grid where wide characters occupy 2 cells
- **Style**: Early Mac System OS aesthetic (not TUI), minimal, no emoji

**DevTools Component** (`src/components/DevTools.tsx`):

- Floating debug panel (bottom-right, 400x500px)
- **Tabs Interface**:
  - **Messages**: Shows conversation history (system, user, assistant) via `ChatMessage` component
    - **Chat Input**: Textarea with autosize, Enter to send, Shift+Enter for newline
  - **Env**: Regenerate UI button, grid stats (30x20), buffer size, latency
  - **Payload**: Raw ASCII output viewer with scroll area
- **Interactive**: Supports sending messages to continue the conversation
- Collapsible to minimal button
- Status bar with BUSY/READY state

**ChatMessage Component** (`src/components/ChatMessage.tsx`):

- Displays individual messages with role-based styling (user/assistant/system)
- Uses `Avatar` component with icons (User, Bot, Cpu)
- Monospace text formatting

Requires `NVIDIA_API_KEY` environment variable.

### Styling Conventions

- **Tailwind v4**: Uses CSS-first configuration in `globals.css` with `@theme inline`
- **Color scheme**: OKLCH color space with CSS variables
- **Border radius**: Uses `rounded-none` for retro terminal aesthetic (see button.tsx)
- **Font**: Maple Mono NF CN loaded from ZeoSeven CDN for Chinese monospace support

### Path Aliases

```json
"@/*": "./*"
```

All imports use `@/` prefix referencing the project root.
