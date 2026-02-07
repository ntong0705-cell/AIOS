# AIOS Interaction Specification (Phase 2)

## 1. The "Ref" Interaction Model
*   **Principle:** Every Ref ID (`@1`, `@2`, etc.) is a first-class citizen in the VFS.
*   **Registry:** The Renderer must maintain a `LiveRefMap` that maps IDs to their current (x, y, w, h) coordinates in the 30x20 grid.
*   **Interaction Path:** User input starting with `@N` (e.g., `@1 open`) should be translated into a VFS action on `/dev/ui/refs/@N`.

## 2. Stylistic Enhancements (Color & Effects)
*   **Tags:** 
    - `<Color fg="hex|name" bg="hex|name">...</Color>`
    - `<Effect type="blink|glitch|bold">...</Effect>`
*   **Metabolic Impact:** 
    - Color and effects increase `Heat` but not `Energy`.
    - `Heat` penalty: Bright/Saturated colors (+2 heat), Animations (+5 heat per turn).

## 3. Focus & Events
*   **Perception Injection:** The `[SNAPSHOT]` block should optionally include an `[ACTIVE_REFS]` metadata section if the user is interacting with specific IDs.
*   **Input Translation:** The Kernel must support "Virtual Tapping". If the client sends a coordinate click (x,y), the Bridge must resolve it to a Ref ID before passing it to the Agent.

## 4. Direction for Executors
- Build the `RefRegistry` to track spatial positions of TML elements.
- Enhance `ServerRenderer` to emit ANSI escape codes for colors/effects.
- Update `Metabolism` to calculate "Stylistic Heat".
