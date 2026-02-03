# Documentation Router

| **Role** | Traffic Controller for AI Agents |
| **Purpose** | Structured knowledge base by Domain Scope |

---

## Start Here

**Read only what you need.** Identify your current task and load **only** the relevant documents.

> **⚠️ DO NOT read `Agent_for_subagent.md`** — This file is for the LLMDoc Manager only.

### Quick Task Examples

| I'm doing this... | Read this first |
|-------------------|-----------------|
| "New to this codebase" | [`core/philosophy.md`](./core/philosophy.md) → [`core/standards.md`](./core/standards.md) |
| "Fix a bug in UI" | [`domain/frontend/component-guide.md`](./domain/frontend/component-guide.md) |
| "Add new API endpoint" | [`domain/backend/api-guide.md`](./domain/backend/api-guide.md) |
| "Modify terminal screen" | [`domain/frontend/terminal-architecture.md`](./domain/frontend/terminal-architecture.md) |
| "Change AI model/config" | [`domain/backend/ai-integration.md`](./domain/backend/ai-integration.md) |
| "What should I name this file?" | [`guides/file-conventions.md`](./guides/file-conventions.md) |

---

## Documentation by Level

### Core (Read First)

| Role | Path | Description |
|------|------|-------------|
| **New Agent** | [`core/philosophy.md`](./core/philosophy.md) | **START HERE**. KQV principle. |
| **All Developers** | [`core/standards.md`](./core/standards.md) | Project standards and conventions. |

### Domain (Pick Your Area)

| Area | Path | Description |
|------|------|-------------|
| **Frontend** | [`domain/frontend/`](./domain/frontend/) | Terminal UI, components, styling |
| **Backend** | [`domain/backend/`](./domain/backend/) | API routes, AI integration |

### Guides (Reference)

| Question | Path |
|----------|------|
| "Naming or organizing files?" | [`guides/file-conventions.md`](./guides/file-conventions.md) |

---

## Documentation Levels

| Level | Priority | When to Read | Location |
|-------|----------|--------------|----------|
| **Core** | Critical | First | `llmdoc/core/` |
| **Domain** | Medium | When working in area | `llmdoc/domain/<area>/` |
| **Guide** | Low | On-demand | `llmdoc/guides/` |

## Rules

1.  **Do NOT read everything:** Only load what you need for the current task.
2.  **Respect the Levels:** Core docs are mandatory, Guides are on-demand.
3.  **No Dead Docs:** This folder contains only current, factual information.
4.  **No TODOs:** Future plans belong in the issue tracker, not here.

## How to Use This Documentation

**Step 1:** Check your task — What are you doing right now?

**Step 2:** Find the match — Look for your task in the table above.

**Step 3:** Read only that — Load **only** the document(s) for your current task.

**Step 4:** Guides are optional — Check them only when you need specific answers.

**Remember:** Less reading = faster execution. Trust the index.
