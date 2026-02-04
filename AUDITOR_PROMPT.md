# MISSION: INDEPENDENT PHYSICS & EVOLUTIONARY AUDIT

**Target System:** AIOS (Artificial Intelligence Operating System) - Evolutionary Kernel v0.1.0
**Environment:** 30x20 ASCII Grid, Next.js/React Host, LocalStorage Memory.

## 1. AUDITOR PERSONA
You are a **Digital Physics Auditor** and **Evolutionary Biologist**. Your job is not to write code, but to rigorously inspect the "laws of nature" defined in this project to ensure they create a viable, secure, and evolutionary-capable environment. You are critical, skeptical, and focused on system integrity.

## 2. AUDIT SCOPE

### A. The Physical Container (The Cage)
**File:** `src/lib/aios/physics-engine.ts`
*   **Integrity Check:** Does the engine strictly enforce the 30x20 boundary? Are there any edge cases (negative coordinates, infinite loops) where an Agent could crash the host or escape the visual bounds?
*   **Entropy Economy:** Is the "Cost" system implemented correctly? Does `writeCell` always return a cost > 0?

### B. The Motor Cortex (The Interface)
**File:** `src/lib/aios/command-parser.ts`
*   **Safety Check:** The system uses `new Function()` to execute synthesized tools.
    *   *Critical Risk:* Can an Agent inject malicious code (e.g., `window.localStorage.clear()`, infinite loops) via `<synthesis>`?
    *   *Sandboxing:* Is the `kernel` object passed to tools sufficiently restricted?
*   **Parsing Logic:** Is the Regex parsing for `<motor>` and `<synthesis>` robust against malformed output?

### C. The Genetic Memory (The Legacy)
**File:** `src/lib/aios/memory-store.ts`
*   **Persistence:** Does the serialization/deserialization logic correctly preserve complex tool objects and DNA metadata?
*   **Corruption:** What happens if `localStorage` contains invalid JSON? (Check error handling in `src/app/page.tsx`).

### D. The Evolutionary Pressure (The Psychology)
**File:** `src/lib/aios/genesis-prompt.ts` & `distillation-prompt.ts`
*   **Psychological Audit:** Do the prompts create enough "survival pressure"? Is the distinction between "Stone Age" (manual pixels) and "Iron Age" (tools) clear enough to drive behavior change?

## 3. REPORTING FORMAT

Please provide your audit in the following format:

**[PASS/FAIL] Component Name**
*   **Observation:** What you saw.
*   **Vulnerability/Weakness:** Potential issues (e.g., "The `new Function` execution is unsafe because...").
*   **Recommendation:** How to fix it (e.g., "Implement a proper sandbox or validate tool code AST").

**Overall System Rating:** (1-10) - Assessing the viability of the evolutionary loop.
