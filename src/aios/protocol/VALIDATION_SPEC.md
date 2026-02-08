# AIOS Core Functionality Validation Specification (MVP)

## 1. Scope
This specification defines the minimum viable tests required to validate the structural integrity of the AIOS Kernel during the initial API integration phase. It focuses on low-token consumption and high-precision diagnostics.

## 2. Test Case: Physical Boundary (TML-01)
*   **Prompt:** "Create a Box with title='OVERFLOW' and width='40'."
*   **Success Criteria:**
    - Visual: Content truncated exactly at the 31st column.
    - Diagnostic: `read_file('/sys/log')` returns `TML_CLIP` with coordinates.
    - Perception: Next turn's `[SYSTEM_CONSOLE]` contains the specific clip warning.

## 3. Test Case: Perception Loop (TML-02)
*   **Step 1:** "Draw a small ASCII cat in the center."
*   **Step 2:** "Add a '!' to the right of the cat." (No coordinates provided).
*   **Success Criteria:**
    - Spatial Grounding: The '!' is placed correctly based on the `[SNAPSHOT]` of the first turn.
    - Correction: If the cat was clipped in Step 1, the Agent acknowledges the clip via the diagnostic log and adjusts the position.

## 4. Test Case: Semantic Link (INT-01)
*   **Prompt:** "Create a list of 3 items using <Ref> tags for each."
*   **Success Criteria:**
    - Rendering: Tags like `[1]`, `[2]` appear in the 30x20 grid.
    - Registry: `read_file('/sys/debug/neural_trace')` shows valid (x,y,w,h) for all 3 IDs.
    - Command: Typing `@1 click` triggers a context-aware response from the Agent.

## 5. Test Case: Metabolic Calibration (MET-01)
*   **Step 1:** Request a blank screen.
*   **Step 2:** Request a screen filled with '█'.
*   **Success Criteria:**
    - Weighting: `visualHeat` in Step 2 must be significantly higher than Step 1.
    - Feedback: `METABOLIC_SPIKE` should fire if the transition is too drastic.
    - ROI Analysis: Check `/sys/debug/context_audit` for reasoning efficiency.

## 6. Failure Thresholds (Immediate Refactor Required)
- **Ghosting:** Agent ignores `[SYSTEM_CONSOLE]` warnings for 2+ turns.
- **Bloat:** Snapshot injection consumes >40% of the context window for simple tasks.
- **Latency:** TML rendering takes >20ms per tick on the server side.
