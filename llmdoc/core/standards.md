# Global Standards

**Level**: Core Standard | **Priority**: High | **Scope**: Global

## Visual Rigor: Deterministic Monospace Grid (DMA)

**Principle:** Precision over Fluidity.

1.  **Strict Grid:** The UI is a 2D array of cells.
2.  **1:2 Ratio:** Cells must strictly adhere to a 1:2 width-height ratio (e.g., 16px \* 32px).
3.  **Font:** Strictly use `Maple Mono NF CN`.
4.  **Wide Characters:** Use `src/lib/char-utils.ts` for strict Unicode width handling (CJK = 2 cells).

## Component Focus

- **Atomic Responsibility:** One component, one job.
- **Client Boundaries:** Explicitly mark interactive components with `"use client"`.

## Library-First Development

**Principle:** Reuse over Reinvention.

Before implementing a custom solution:

1.  **Check existing dependencies** - shadcn/ui, Radix UI, Base UI
2.  **Use `npx shadcn add <component>`** - For standard UI patterns
3.  **Extend, don't duplicate** - Wrap existing components rather than rebuilding

**Rationale:** Mature libraries provide accessibility, keyboard navigation, and tested behavior out of the box. Custom implementations introduce maintenance burden and accessibility risks.
