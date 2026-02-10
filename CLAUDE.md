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

### Four-Layer Architecture

```
src/
  schemas/           # Layer 1: Type definitions (single source of truth)
    core.ts          # ISession, SystemMode, IRenderer, StructuredReceipt
    constants.ts     # TERMINAL, METABOLISM, TML_SYNTAX, ANSI_COLORS
    tml.ts           # ITMLState, TMLMessage, TMLAgentAction, ITMLNode
    agent.ts         # AgentConfig, ReActState, ToolDefinition, Message
    vdom-schema.ts   # Zod schemas for UI virtual DOM
    direct-channel-schema.ts  # Zod schemas for JSON-RPC

  services/          # Layer 2: Business logic
    kernel/          # Agent loop, courier, diagnostics, streaming
    session/         # Session factory, mutations, metabolism, formatters
    stores/          # Session stores (memory, drizzle, file)
    tml/             # TML parser, tags, buffer, style-tracker, ref-registry
    tools/           # Tool registry, action-builders, vdom-helpers
    vfs/             # Virtual filesystem dispatcher
    renderer/        # Box, text, list, input React components (ink)
    bridge/          # Agent SDK, session pool, health monitor, cache
    ui-bridge/       # KernelBridge, TML bridge, session manager
    prompts/         # System prompt templates

  components/        # Layer 3: UI by feature domain
    chat/            # conversation, message, open-in-chat, queue
    agent/           # agent, plan, task, tool
    code/            # code-block, commit, sandbox, snippet, stack-trace
    media/           # audio-player, image
    input/           # prompt-input, speech-input, attachments, confirmation
    ai-processing/   # chain-of-thought, reasoning
    data/            # file-tree, schema-display, sources, citations
    utility/         # shimmer, canvas, panel, toolbar, controls
    terminal/        # terminal, TerminalScreen
    ui/              # shadcn/ui base components

  features/          # Layer 4: Intent layer (thin API proxies)
    terminal/api/    # AIOS terminal chat (KernelBridge + FileSessionStore)
    chat/api/        # AI SDK chat with metabolism monitoring

  app/               # Next.js App Router (delegates to features/)
    api/chat/route.ts       # → @/features/chat/api/route
    api/aios/chat/route.ts  # → @/features/terminal/api/route
    page.tsx                # Main terminal dashboard page
    aios/page.tsx           # AIOS interactive page

  lib/               # Shared utilities
    utils.ts         # cn() for Tailwind classes
    char-utils.ts    # CJK/emoji width detection
    constants.ts     # TERMINAL_FONT_FAMILY
```

### Key Concepts

- **Metabolism System**: Sessions track energy (decays with tokens), heat (rises with reasoning), load. Energy depletion triggers INTERRUPT mode.
- **TML (Terminal Markup Language)**: Custom 30x20 terminal markup with box/text/list/input tags, parsed and rendered to ANSI frames.
- **SystemMode**: State machine — BOOT → ROOT (dashboard/launcher) → APP (running app) → INTERRUPT (energy depleted).
- **KernelBridge**: Orchestrates TML agent loop, session persistence, and streaming ANSI output.

### AI Chat Integration

Two chat endpoints:
- `/api/aios/chat` — Terminal chat via KernelBridge + FileSessionStore, streams ANSI text
- `/api/chat` — AI SDK chat via SiliconFlow API with metabolism monitoring

Requires `SILICONFLOW_API_KEY` (or `NVIDIA_API_KEY`) environment variable.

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
