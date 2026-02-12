/**
 * AIOS Visual Heat Metabolism System
 *
 * Calculates energy consumption based on screen pixel density.
 * For a 30x20 physical terminal system (600 pixels total).
 */


// ==========================================
// Terminal Constants (inlined to avoid circular dependency)
// ==========================================

/** Total cells in terminal (80x40 = 3200) - must match TERMINAL.CELLS in constants.ts */
const TOTAL_PIXELS = 3200;

// ==========================================
// Configuration
// ==========================================

export interface HeatConfig {
  tokenWeight: number;      // Energy cost per token
  pixelWeight: number;      // Energy cost per pixel
  densityThreshold: number; // Density threshold for penalty (0-1)
}

const DEFAULT_CONFIG: HeatConfig = {
  tokenWeight: 0.1,
  pixelWeight: 0.05,
  densityThreshold: 0.8, // 80% density triggers penalty
};

// ==========================================
// Pixel Density Calculation
// ==========================================

/**
 * Calculates pixel density (0-1) based on non-space characters.
 *
 * Supports two signatures:
 * - calculatePixelDensity(snapshot: string): number - counts non-space chars from string
 * - calculatePixelDensity(nonSpaceChars: number): number - uses pre-computed count
 *
 * @param input - Terminal ASCII snapshot string or count of non-space characters
 * @returns Pixel density between 0 and 1
 */
export function calculatePixelDensity(input: string | number): number {
  let nonSpaceCount: number;

  if (typeof input === 'number') {
    // Legacy signature: pre-computed non-space character count
    nonSpaceCount = input;
  } else if (!input || input.length === 0) {
    // Empty string
    return 0;
  } else {
    // New signature: count non-space characters from string
    nonSpaceCount = 0;
    for (const char of input) {
      if (char !== ' ' && char !== '\n' && char !== '\r' && char !== '\t') {
        nonSpaceCount++;
      }
    }
  }

  // Calculate density (capped at 1)
  return Math.min(1, nonSpaceCount / TOTAL_PIXELS);
}

// ==========================================
// Visual Heat Calculation
// ==========================================

/**
 * Calculates visual heat (0-100) based on tokens and pixel density.
 *
 * Supports two signatures:
 * - calculateVisualHeat(snapshot: string, tokenCount: number, config?): number - calculates from snapshot
 * - calculateVisualHeat(tokenCount: number, pixelDensity: number): number - uses pre-computed values
 *
 * Formula:
 * - Base heat = (tokens × tokenWeight) + (charCount × density × pixelWeight)
 * - High density penalty: if density > threshold, add (density - threshold) × 100
 *
 * @param arg1 - Snapshot string or token count
 * @param arg2 - Token count or pixel density
 * @param config - Optional partial heat configuration (only for snapshot signature)
 * @returns Visual heat value between 0 and 100
 */
export function calculateVisualHeat(
  arg1: string | number,
  arg2: number,
  config?: Partial<HeatConfig>
): number {
  // Determine which signature is being used
  if (typeof arg1 === 'string') {
    // New signature: calculateVisualHeat(snapshot, tokenCount, config?)
    const snapshot = arg1;
    const tokenCount = arg2;
    const cfg = { ...DEFAULT_CONFIG, ...config };

    // Calculate density and character count
    const density = calculatePixelDensity(snapshot);

    // Count actual non-whitespace characters
    let charCount = 0;
    for (const char of snapshot) {
      if (char !== ' ' && char !== '\n' && char !== '\r' && char !== '\t') {
        charCount++;
      }
    }

    // Base heat calculation
    const tokenHeat = tokenCount * cfg.tokenWeight;
    const pixelHeat = charCount * density * cfg.pixelWeight;
    let totalHeat = tokenHeat + pixelHeat;

    // High density penalty
    if (density > cfg.densityThreshold) {
      const penalty = (density - cfg.densityThreshold) * 100;
      totalHeat += penalty;
    }

    // Cap at 100
    return Math.min(100, totalHeat);
  } else {
    // Legacy signature: calculateVisualHeat(tokenCount, pixelDensity)
    const tokenCount = arg1;
    const pixelDensity = arg2;

    // Use default config values for legacy calculation
    const tokenHeat = tokenCount * DEFAULT_CONFIG.tokenWeight;
    const densityCost = pixelDensity * 100 * DEFAULT_CONFIG.pixelWeight;
    return Math.min(tokenHeat + densityCost, 100);
  }
}

