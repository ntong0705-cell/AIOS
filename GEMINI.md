# AIOS (Next.js App)

## Project Overview

This is a Next.js 16 application using React 19, TypeScript, and Tailwind CSS v4. It utilizes Shadcn UI for its component library.

## Tech Stack

- **Framework:** Next.js 16.1.6 (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS v4
- **UI Components:** Shadcn UI (Radix UI + Lucide Icons)
- **Linting:** ESLint

## Build and Run

- **Development:** `npm run dev`
- **Build:** `npm run build`
- **Start Production:** `npm run start`
- **Lint:** `npm run lint`

## Development Conventions

- **Directory Structure:**
  - `app/`: Next.js App Router pages and layouts.
  - `components/ui/`: Shadcn UI components.
  - `components/`: Custom application components.
  - `lib/`: Utility functions (e.g., `utils.ts` for `cn`).
- **Imports:** Use `@/` alias for imports (e.g., `@/components/ui/button`).
- **Styling:** Use Tailwind utility classes.
- **Components:** React Server Components (RSC) by default. Use `"use client"` directive only when necessary (state, effects, interactivity).

## Agent Instructions

- **Tone:** **STRICTLY NO AI FLAVOR.**
  - **Do not** use conversational fillers ("Here is the code", "I have updated the file").
  - **Do not** provide summaries unless explicitly asked.
  - **Do not** express emotions or polite pleasantries ("Happy to help", "Great choice").
  - **Be concise.** Output code or perform actions directly.
- **Performance:** Adhere to Vercel React Best Practices.
  - Eliminate waterfalls (parallelize async operations).
  - Optimize bundle size (avoid large dependencies/barrel files if possible).
  - Minimize client-side re-renders.
