# Global Standards

**Scope:** Global (Must be read by ALL Agents)

## Visual Rigor: Deterministic Monospace Grid (DMA)

**Principle:** Precision over Fluidity.

1.  **Strict Grid:** The UI is a 2D array of cells.
2.  **1:2 Ratio:** Cells must strictly adhere to a 1:2 width-height ratio (e.g., 16px * 32px).
3.  **Font:** Strictly use `Maple Mono NF CN`.
4.  **Wide Characters:** Use `lib/char-utils.ts` for strict Unicode width handling (CJK = 2 cells).

## Component Focus

*   **Atomic Responsibility:** One component, one job.
*   **Client Boundaries:** Explicitly mark interactive components with `"use client"`.
