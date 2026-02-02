# Documentation Router

**Role:** Traffic Controller for AI Agents

This directory serves as the knowledge base for the project. It is structured by **Domain Scope** to minimize context usage.

## 🟢 Start Here

Identify your current role and load **only** the relevant documents.

| Role / Intent            | Path to Load                                     | Description                                                                                |
| :----------------------- | :----------------------------------------------- | :----------------------------------------------------------------------------------------- |
| **Architect / Lead**     | `llmdoc/core/*.md`                               | Global philosophy (KQV) and project-wide standards.                                        |
| **Frontend Developer**   | `llmdoc/frontend/*.md`                           | UI components, rendering engine, and asset pipelines.                                      |
| **Frontend Performance** | `llmdoc/frontend/vercel-react-best-practices.md` | React/Next.js performance optimization guidelines.                                         |
| **LlmDoc Manager**       | `llmdoc/Agent_for_subagent.md`                   | **Maintains this directory**. Only llmdoc manager can read. Ensures scoping and freshness. |
| **New Agent Onboarding** | `llmdoc/core/philosophy.md`                      | Understanding the "Intent-Content Separation" mandate.                                     |

## 🚫 Rules

1.  **Do NOT read everything:** Only load what you need for the current task.
2.  **No Dead Docs:** This folder contains only current, factual information.
3.  **No TODOs:** Future plans belong in the issue tracker, not here.
