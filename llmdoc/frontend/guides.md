# Frontend Guides

**Scope:** Frontend / UI Agents

## How to Add a New ASCII Screen

1.  **Define Content:**
    *   Create or update a file in `lib/data/` (e.g., `lib/data/screens.ts`).
    *   Export a constant string: `export const MY_SCREEN = "..."`.
2.  **Compose Intent:**
    *   Import the constant in your page or layout.
    *   Pass it to `<TerminalScreen content={MY_SCREEN} />`.

## How to Handle Wide Character Exceptions

If a character renders incorrectly (e.g., a new icon is detected as 1-width but renders as 2-width):
1.  **Do not hack the CSS.**
2.  Update the source of truth: `lib/char-utils.ts`.
3.  Add the character's Unicode range to the detection logic.
