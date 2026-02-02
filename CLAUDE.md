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
- **AI Integration**: Vercel AI SDK with NVIDIA API (Minimax M2.1 model)
- **Font**: Maple Mono NF CN (Chinese monospace font from ZeoSeven)

### Key Directories

```
src/
  app/
    api/chat/route.ts      # NVIDIA AI streaming endpoint
    page.tsx               # Main page with terminal dashboard
    layout.tsx             # Root layout with font loading
    globals.css            # Tailwind v4 CSS configuration

  components/
    TerminalScreen.tsx     # Interactive ASCII terminal grid component (PascalCase)
    DevCard.tsx            # Developer info card component (PascalCase)
    ui/                    # shadcn/ui base components (kebab-case: button, alert-dialog, etc.)

  lib/
    utils.ts               # cn() utility for Tailwind classes
    char-utils.ts          # Unicode wide character detection (CJK/emoji)
    constants.ts           # TERMINAL_FONT_FAMILY and other constants
    data/
      ascii-ui.ts          # SYSTEM_DASHBOARD ASCII art content
      metadata.ts          # App metadata
      system-messages.ts   # System monitor data labels/values
```

### Terminal Screen Architecture

The `TerminalScreen` component (`src/components/TerminalScreen.tsx`) is the core interactive element:

- **Grid-based rendering**: Creates a fixed-width x height grid of characters
- **Wide character support**: Uses `src/lib/char-utils.ts` to handle CJK characters and emoji that occupy 2 columns
- **Selection system**: Mouse drag to select text, with visual highlighting
- **Copy support**: Selected content can be copied to clipboard with proper formatting

### AI Chat Integration

The chat API (`src/app/api/chat/route.ts`) uses:
- NVIDIA's API endpoint (`integrate.api.nvidia.com`)
- Minimax M2.1 model
- Streaming responses via Vercel AI SDK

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
