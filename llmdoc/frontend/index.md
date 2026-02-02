# Frontend Documentation

**Level**: Domain Knowledge
**Scope**: Frontend/UI Agents only

---

## Documents

| Document                                                           | When to Read           | Description                                               |
| ------------------------------------------------------------------ | ---------------------- | --------------------------------------------------------- |
| [architecture.md](./architecture.md)                               | Understanding system   | TerminalScreen, DevTools, data flow, AI integration       |
| [guides.md](./guides.md)                                           | Building components    | Component principles, shadcn/ui usage, naming conventions |
| [vercel-react-best-practices.md](./vercel-react-best-practices.md) | Optimizing performance | React/Next.js performance guidelines                      |

---

## Prerequisites

Read before entering this section:

1. [core/philosophy.md](../core/philosophy.md) - KQV understanding
2. [core/standards.md](../core/standards.md) - DMA Grid, Component Focus

---

## Key Components

- `TerminalScreen.tsx` - ASCII grid rendering engine
- `devtools/` - Debug panel with modular architecture
  - `index.tsx` - Main container with sidebar navigation
  - `ContextModule.tsx` - Conversation flow with snapshots
  - `FileSystemModule.tsx` - Mock file system browser
  - `LayoutModule.tsx` - Layout template library
- `ChatMessage.tsx` - Markdown-enabled message display

---

[← Back to Root](../index.md)
