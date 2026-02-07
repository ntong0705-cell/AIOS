/**
 * AIOS Visual Heat Metabolism System
 *
 * Calculates energy consumption based on screen pixel density.
 * For a 30x20 physical terminal system (600 pixels total).
 */

import type { ISession } from '../../protocol/core';
import { updateMetabolism } from './metabolism';
import type { StyleUsage } from '../../tml/style-tracker';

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
// Style Heat Configuration
// ==========================================

/**
 * Extended heat configuration including style penalties.
 */
export interface StyleHeatConfig extends HeatConfig {
  colorPenalty: number;   // Heat added per bright color cell (default: 2)
  effectPenalty: number;  // Heat added per animated cell per turn (default: 5)
}

const DEFAULT_STYLE_CONFIG: StyleHeatConfig = {
  ...DEFAULT_CONFIG,
  colorPenalty: 2,
  effectPenalty: 5,
};

// Total pixels in 30x20 terminal
const TOTAL_PIXELS = 600;

// ==========================================
// Pixel Density Calculation
// ==========================================

/**
 * Calculates pixel density (0-1) based on non-space characters.
 * @param snapshot - 30x20 ASCII snapshot string (600 characters)
 * @returns Pixel density between 0 and 1
 */
export function calculatePixelDensity(snapshot: string): number {
  if (!snapshot || snapshot.length === 0) {
    return 0;
  }

  // Count non-space characters
  let nonSpaceCount = 0;
  for (const char of snapshot) {
    if (char !== ' ' && char !== '\n' && char !== '\r' && char !== '\t') {
      nonSpaceCount++;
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
 * Formula:
 * - Base heat = (tokens × tokenWeight) + (charCount × density × pixelWeight)
 * - High density penalty: if density > threshold, add (density - threshold) × 100
 *
 * @param snapshot - 30x20 ASCII snapshot string
 * @param tokenCount - Number of tokens consumed
 * @param config - Optional partial heat configuration
 * @returns Visual heat value between 0 and 100
 */
export function calculateVisualHeat(
  snapshot: string,
  tokenCount: number,
  config?: Partial<HeatConfig>
): number {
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
}

// ==========================================
// Style Heat Calculation
// ==========================================

/**
 * Calculates style-based heat penalty.
 *
 * Style heat only affects the heat metric, NOT energy consumption.
 * - Each bright color cell adds `colorPenalty` heat
 * - Each animated effect cell adds `effectPenalty` heat per turn
 *
 * @param styleUsage - Style usage statistics from StyleTracker
 * @param config - Optional partial style heat configuration
 * @returns Style heat penalty value
 */
export function calculateStyleHeat(
  styleUsage: StyleUsage,
  config?: Partial<StyleHeatConfig>
): number {
  const cfg = { ...DEFAULT_STYLE_CONFIG, ...config };

  const colorHeat = styleUsage.brightColors * cfg.colorPenalty;
  const effectHeat = styleUsage.effects * cfg.effectPenalty;

  return colorHeat + effectHeat;
}

/**
 * Calculates visual heat including style penalties.
 *
 * This is an enhanced version that combines:
 * 1. Base heat from tokens and pixel density
 * 2. Style heat from bright colors and animated effects
 *
 * The result is capped at 100.
 *
 * @param snapshot - 30x20 ASCII snapshot string
 * @param tokenCount - Number of tokens consumed
 * @param styleUsage - Style usage statistics from StyleTracker
 * @param config - Optional partial style heat configuration
 * @returns Total visual heat value between 0 and 100
 */
export function calculateVisualHeatWithStyle(
  snapshot: string,
  tokenCount: number,
  styleUsage: StyleUsage,
  config?: Partial<StyleHeatConfig>
): number {
  // 1. Calculate base heat (existing logic)
  const baseHeat = calculateVisualHeat(snapshot, tokenCount, config);

  // 2. Calculate style heat
  const styleHeat = calculateStyleHeat(styleUsage, config);

  // 3. Total heat (capped at 100)
  return Math.min(100, baseHeat + styleHeat);
}

// ==========================================
// Energy Consumption with Heat
// ==========================================

/**
 * Consumes energy based on tokens and visual heat from screen density.
 *
 * @param session - Current session state
 * @param tokens - Number of tokens consumed
 * @param snapshot - 30x20 ASCII screen snapshot
 * @param config - Optional partial heat configuration
 * @returns Updated session with reduced energy
 */
export function consumeEnergyWithHeat(
  session: ISession,
  tokens: number,
  snapshot: string,
  config?: Partial<HeatConfig>
): ISession {
  const cfg = { ...DEFAULT_CONFIG, ...config };

  // Calculate visual heat
  const visualHeat = calculateVisualHeat(snapshot, tokens, cfg);

  // Calculate total energy consumption
  // Base: tokens × tokenWeight
  // Additional: visualHeat contributes to energy cost
  const baseEnergyConsumed = tokens * cfg.tokenWeight;
  const heatEnergyConsumed = visualHeat * 0.01; // Scale heat to energy

  const totalEnergyConsumed = baseEnergyConsumed + heatEnergyConsumed;
  const newEnergy = Math.max(0, session.metabolism.energy - totalEnergyConsumed);

  return updateMetabolism(session, { energy: newEnergy });
}
