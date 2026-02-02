# Documentation Router

**Role:** Traffic Controller for AI Agents

This directory serves as the knowledge base for the project. It is structured by **Domain Scope** to minimize context usage.

## 🟢 Start Here

**Read only what you need.** Identify your current task and load **only** the relevant documents.

> **⚠️ DO NOT read `Agent_for_subagent.md`** — This file is for the LlmDoc Manager only. You don't need it.

| Role / Intent            | Path to Load                                     | Level    | Description                                                                         |
| :----------------------- | :----------------------------------------------- | :------- | :---------------------------------------------------------------------------------- |
| **New Agent Onboarding** | `llmdoc/core/philosophy.md`                      | Core     | **START HERE**. Intent-Content Separation (KQV) - mandatory reading for all agents. |
| **Architect / Lead**     | `llmdoc/core/standards.md`                       | Core     | Global standards (DMA Grid, Component Focus, Library-First).                        |
| **Frontend Developer**   | `llmdoc/frontend/architecture.md`                | Domain   | UI architecture, data flow, component relationships.                                |
| **Frontend Developer**   | `llmdoc/frontend/guides.md`                      | Domain   | Component development principles, extending shadcn/ui.                              |
| **Frontend Performance** | `llmdoc/frontend/vercel-react-best-practices.md` | Domain   | React/Next.js performance optimization guidelines.                                  |
| **Naming: Files**        | `llmdoc/guides/file-naming.md`                   | Guide    | When creating files. Naming conventions by location.                                |
| **Naming: Parameters**   | `llmdoc/guides/parameter-naming.md`              | Guide    | When writing functions. Parameter, variable, and Props naming.                      |
| **File Organization**    | `llmdoc/guides/file-organization.md`             | Guide    | When organizing code. Directory structure and file placement.                       |
| ~~LlmDoc Manager~~       | ~~`llmdoc/Agent_for_subagent.md`~~               | Internal | **DO NOT READ** — For LlmDoc Manager only. Not for you.                             |

## 📚 Browse by Category

| Category     | Index                                    | Description                                     |
| ------------ | ---------------------------------------- | ----------------------------------------------- |
| **Core**     | [core/index.md](./core/index.md)         | Philosophy and standards - All agents must read |
| **Frontend** | [frontend/index.md](./frontend/index.md) | UI components, architecture, guides             |
| **Guides**   | [guides/index.md](./guides/index.md)     | Reference docs - On-demand reading              |

## Documentation Levels

| Level        | Priority      | When to Read                | Location                              |
| :----------- | :------------ | :-------------------------- | :------------------------------------ |
| **Core**     | Critical/High | Before any work             | `llmdoc/core/`                        |
| **Domain**   | Medium        | When working in that domain | `llmdoc/frontend/`, `llmdoc/backend/` |
| **Guide**    | Low           | On-demand, when needed      | `llmdoc/guides/`                      |
| **Internal** | -             | Special roles only          | `llmdoc/Agent_for_subagent.md`        |

## 🚫 Rules

1.  **Do NOT read everything:** Only load what you need for the current task.
2.  **Respect the Levels:** Core docs are mandatory, Guides are on-demand.
3.  **No Dead Docs:** This folder contains only current, factual information.
4.  **No TODOs:** Future plans belong in the issue tracker, not here.

## ✅ How to Use This Documentation

**Step 1:** Check your task — What are you doing right now?

**Step 2:** Find the match — Look for your task in the table above.

**Step 3:** Read only that — Load **only** the document(s) for your current task.

**Step 4:** Guides are optional — `llmdoc/guides/` docs are reference material. Check them only when you need to know "how do I name this?" or "where should I put this file?"

**Remember:** Less reading = faster execution. Trust the index.
