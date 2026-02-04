export const PHYSICS_CONSTANTS = {
  VRAM: {
    WIDTH: 30,
    HEIGHT: 20,
  },
  ENTROPY: {
    MAX_TOKENS: 8192, // Context window limit (approx)
    CRITICAL_THRESHOLD: 0.9, // 90% -> Force Reset
    WARNING_THRESHOLD: 0.7, // 70% -> Warning
  },
  PROTOCOL: {
    SCREEN_START: "```screen",
    SCREEN_END: "```",
  }
} as const;
