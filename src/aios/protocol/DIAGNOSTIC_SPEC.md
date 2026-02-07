# AIOS Diagnostic & Observability Specification (Phase 2.5)

## 1. The Kernel Log (`/sys/log`)
*   **Definition:** A circular buffer of the last 50 system events.
*   **Event Types:**
    - `TML_CLIP`: Triggered when text exceeds 30 cols or 20 rows.
    - `TML_PARSE_ERR`: Triggered by malformed tags during streaming.
    - `VFS_DENIED`: Unauthorized path access.
    - `METABOLIC_SPIKE`: Rapid heat increase (>15 in one tick).

## 2. Telemetry Metrics (`/sys/telemetry`)
*   **Execution Entropy:** Ratio of TML tags to raw ASCII content.
*   **Pixel Density History:** 10-tick history of screen occupancy.
*   **Latency Trace:** Time taken from Token-in to ANSI-out.

## 3. Developer Perception (The "F12" Block)
*   **Protocol:** When `ISession.mode` has `debug: true`, inject the following into the LLM context:
    ```text
    [SYSTEM_CONSOLE]
    WARN: <Box> at (5,2) clipped by 3 chars.
    INFO: Syscall EXEC_SYS(/sys/energy) success.
    [/SYSTEM_CONSOLE]
    ```

## 4. The Refactor Loop
1.  **Phase A (Action):** Implement code change.
2.  **Phase B (Test):** Run standardized TML stress test.
3.  **Phase C (Analyze):** Read `/sys/log` and `/sys/telemetry`.
4.  **Phase D (Adjust):** If metrics regressed, revert and refine.
