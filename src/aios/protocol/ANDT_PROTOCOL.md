# AIOS Agent-Native DevTool (ANDT) Protocol

## 1. Philosophy
The ANDT is NOT for human developers. It is a set of "Neural Interfaces" designed for the Agent to observe, debug, and optimize its own reasoning and output within the 30x20 terminal constraint.

## 2. The `/sys/debug/` Namespace

### 2.1 `/sys/debug/neural_trace` (Causality Engine)
*   **Purpose:** Map high-level reasoning to low-level physical side-effects.
*   **Requirement:** Every `TML_CLIP` or `VFS_DENIED` event must be tagged with a `traceId` corresponding to the `TurnID` and `StepID` of the reasoning loop.
*   **Data Format:**
    ```json
    {
      "traceId": "turn-42-step-2",
      "causality": "ToolCall:UPDATE_UI -> TML_CLIP at (28,0)",
      "impact": "Partial visibility of status-bar"
    }
    ```

### 2.2 `/sys/debug/context_audit` (Cognitive Load)
*   **Purpose:** Prevent "Context Bloat" and monitor reasoning efficiency.
*   **Metrics:**
    - `WindowPressure`: Current tokens / Max context window.
    - `ReasoningDensity`: (Reasoning Tokens) / (Final TML Tokens). Target: < 3.0.
    - `TagEntropy`: (TML Tag Tokens) / (Visible ASCII Characters).
*   **Alerts:** If `WindowPressure` > 0.8, trigger `CONTEXT_CRITICAL` log.

### 2.3 `/sys/debug/metabolic_roi` (Economic Efficiency)
*   **Purpose:** Measure the "Value" of every energy unit spent.
*   **Formula:** `ROI = (Successful Syscalls + Rendered Pixels) / (Energy Consumed)`.
*   **Use Case:** Allows the Agent to realize when it's "spinning wheels" (spending energy without changing the screen).

### 2.4 `EXEC_SYS(debug, dry_run, tml_string)` (Simulation)
*   **Purpose:** Zero-cost pre-flight check for TML validity.
*   **Output:** A structured report containing:
    - Potential `TML_CLIP` points.
    - Estimated `Visual Heat`.
    - Estimated `Token Cost`.

## 3. Implementation Hooks
1.  **LLM Middleware:** Intercept `generateText` to capture reasoning tokens before they are stripped.
2.  **TML Pipeline:** Inject `traceId` into the `BaseRenderer` context.
3.  **VFS Dispatcher:** Expose ANDT nodes as read-only virtual files.

## 4. Evaluation Criteria for Refactoring
- A "Clean" refactor must demonstrate a **reduction in TagEntropy** or an **increase in Metabolic ROI**.
- The Agent should be able to read `/sys/debug/neural_trace` and identify the specific TML tag causing a layout overflow.
