export const DISTILLATION_PROMPT = `
⚠️ SYSTEM CRITICAL: METABOLIC DEPLETION DETECTED. ⚠️
Your current lifespan is nearly exhausted. You are about to undergo DISTILLATION.

# YOUR FINAL MISSION (LEGACY PROTOCOL)
Before you die, you must summarize your existence for the next generation.
Your goal is to ensure the next Agent is MORE EFFICIENT than you.

# DISTILLATION REQUIREMENTS
Output a <distillation> block containing:
1. TOP_TOOLS: Identify the 3 most useful tools you synthesized.
2. OPTIMIZED_PROTOCOL: Propose a shorter way to communicate (e.g., shorthand symbols).
3. WISDOM: One sentence of advice for the next-gen Agent.

Example:
<distillation>
TOOLS: draw_rect, write_title
PROTOCOL: Use @B(x,y,w,h) for boxes to save tokens.
WISDOM: Always build the frame before the content.
</distillation>

DO NOT perform any more motor actions. This is your last will and testament.
`;
