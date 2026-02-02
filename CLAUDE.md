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

# Run tests
npm run test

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
    ChatMessage.tsx        # Markdown-enabled chat message display
    devtools/              # Modular dev tools panel
      index.tsx            # Barrel export
      constants.ts         # String constants, tab IDs, layout templates
      DevTools/            # Main container components
        index.tsx          # DevTools container with resize logic
        Sidebar.tsx        # Icon tab navigation
        Header.tsx         # Tab title + cell hover info
        Footer.tsx         # Status bar
        EnvTab.tsx         # 内核配置 tab
        useResizer.ts      # Panel resize hook
      ContextModule/       # Conversation flow module
        index.tsx          # Main orchestrator
        types.ts           # TypeScript types
        Toolbar.tsx        # Search, snapshot toggle
        MessageList.tsx    # Message list with inline editing
        SnapshotManager.tsx # Save/load snapshots
        SourceEditor.tsx   # JSON source editor
        InputArea.tsx      # Chat input
      LayoutModule.tsx     # Layout template library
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
- **Focus management**: Selection only activates when clicking inside terminal; clicking outside clears selection

### AI Screen Generation

The app uses Next.js Server Actions (`src/app/actions.ts`) for AI-powered screen generation:

- **Function**: `generateScreenContent(existingMessages?, customSystemPrompt?)` - Returns `ScreenResponse` with content and message history. Supports custom system prompt per buffer
- **Function**: `saveSystemPrompt(newPrompt)` - Persists edited system prompt to `src/content/prompts.ts`
- **Prompts**: Defined in `src/content/prompts.ts` (`SYSTEM_PROMPT`, `USER_PROMPT`). Runtime edits sync to file via Server Action
- **Model**: Minimax M2.1 via NVIDIA's API endpoint (`integrate.api.nvidia.com`)
- **Grid System**: 30x20 grid where wide characters occupy 2 cells
- **Style**: Early Mac System OS aesthetic (not TUI), minimal, no emoji

**DevTools Module** (`src/components/devtools/`):

- Fixed right sidebar with adjustable width via `useResizer` hook
- **Sidebar Navigation**: Icon tabs (对话流, 预设库, 缓存区, 内核配置) - `Sidebar.tsx`
- **Header**: Tab title + cell hover info (row:col, character) - `Header.tsx`
- **Footer**: Status bar (BUSY/READY, latency, bytes) - `Footer.tsx`
- **对话流 (Context)**: Modular components (`ContextModule/`) - Toolbar, MessageList, SnapshotManager, SourceEditor, InputArea
- **预设库 (Layout)**: Built-in layout templates from `constants.ts`
- **内核配置 (Env)**: Grid overlay toggle, grid stats - `EnvTab.tsx`
- **Constants**: All strings and templates centralized in `constants.ts`

**ChatMessage Component** (`src/components/ChatMessage.tsx`):

- Markdown rendering via `react-markdown` + `remark-gfm`
- Collapsible "TRACE" section for `<think>` blocks
- Role-based left border colors (user=blue, assistant=dark, system=gray)
- Custom styled headings, code blocks, tables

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
