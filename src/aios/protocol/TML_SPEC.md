# TML (Terminal Markup Language) Specification

## 1. Philosophy
TML is a symbolic DSL designed to provide "structural rails" for Agent-generated ASCII content. It is NOT a full rendering engine; it is a spatial constraint system.

## 2. Core Tags (Draft)
*Executors are encouraged to extend or refine these as long as they respect the 30x20 grid.*

### `<Box [title="..."] [width=N] [height=N] [border="single|double|none"]>`
*   **Role:** Defines a rectangular boundary.
*   **Constraint:** If width/height are omitted, the box should attempt to "shrink-wrap" its content, or default to the maximum available space.
*   **Alignment:** Borders must be perfectly aligned by the system parser.

### `<Stack dir="row|col">`
*   **Role:** Simple linear positioning.
*   **Fuzziness:** Implementation determines how to handle overflow—truncation is preferred over wrapping.

### `<Ref id="@N">`
*   **Role:** An interactive anchor.
*   **Protocol:** This ID must be persistent across snapshots to allow the user to reference specific UI elements.

## 3. The "Visual Heat" Algorithm (Abstract)
Energy cost per turn = `(Token Count * BaseWeight) + (PixelDensity * HeatWeight)`
*   `PixelDensity` = Count of non-space characters in the final 30x20 render.
*   *Note: Specific weights are to be tuned by the Executor based on LLM performance.*

## 4. Parsing Requirements (For Executors)
1.  **Streaming Safety:** The parser must handle incomplete tags during streaming without crashing.
2.  **Physical Clipping:** Any content exceeding the 30-column or 20-row limit must be hard-clipped.
3.  **Snapshot Generation:** The renderer must be able to produce a "Clean ASCII" version of the TML for context injection.
