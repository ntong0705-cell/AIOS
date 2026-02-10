/**
 * AIOS Metabolism Types
 *
 * Visual heat and metabolic impact type definitions.
 * Extracted from tml.ts for finer-grained module boundaries.
 */

// ==========================================
// Metabolism Types
// ==========================================

/**
 * Visual heat calculation result
 */
export interface IVisualHeat {
  tokenCost: number;
  densityCost: number;
  totalCost: number;
  pixelDensity: number;
  isHighDensity: boolean;
}

/**
 * Metabolic impact data from TML rendering
 * Contains energy costs and heat metrics calculated during rendering
 */
export interface IMetabolicImpact {
  /** Visual heat score (0 - 100) */
  visualHeat: number;
  /** Energy cost based on token count and pixel density */
  energyCost: number;
  /** Token count that contributed to energy calculation */
  tokenCount: number;
  /** Pixel density ratio (0.0 - 1.0) */
  pixelDensity: number;
  /** Whether density exceeds high-density threshold */
  isHighDensity: boolean;
  /** Heat penalty applied if high density (0 if not) */
  densityHeatPenalty: number;
}

/** Re-export MetabolismConfig from constants */
export type { MetabolismConfig } from './constants';
