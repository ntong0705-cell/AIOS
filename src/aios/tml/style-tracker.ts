/**
 * Style Tracker System
 *
 * Tracks style usage (bright colors, effects) for heat calculation.
 * Used by the visual heat system to apply style-based heat penalties.
 */

import { isBrightColor } from './color-utils';

/**
 * Style usage statistics
 */
export interface StyleUsage {
  brightColors: number;  // Number of cells using bright colors
  effects: number;       // Number of cells using animation effects
  totalCells: number;    // Total cells counted
}

/**
 * Effect types that can be tracked
 */
export type EffectType = 'bold' | 'dim' | 'underline' | 'blink' | 'reverse' | 'hidden';

/**
 * Configuration for effect tracking
 */
export interface EffectConfig {
  /** Effects that count as "animation" for heat calculation */
  animatedEffects: Set<EffectType>;
}

const DEFAULT_EFFECT_CONFIG: EffectConfig = {
  animatedEffects: new Set<EffectType>(['blink']),
};

/**
 * Style Tracker class
 *
 * Tracks the usage of bright colors and animated effects across terminal cells.
 * This data is used to calculate additional heat penalties.
 */
export class StyleTracker {
  private brightColorCount: number = 0;
  private effectCount: number = 0;
  private totalCellCount: number = 0;
  private effectConfig: EffectConfig;

  constructor(effectConfig?: Partial<EffectConfig>) {
    const mergedEffects = new Set<EffectType>(DEFAULT_EFFECT_CONFIG.animatedEffects);
    if (effectConfig?.animatedEffects) {
      effectConfig.animatedEffects.forEach(effect => mergedEffects.add(effect));
    }

    this.effectConfig = {
      ...DEFAULT_EFFECT_CONFIG,
      ...effectConfig,
      animatedEffects: mergedEffects,
    };
  }

  /**
   * Records color usage for a number of cells.
   *
   * @param color - Color code, name, or hex value
   * @param cellCount - Number of cells using this color
   */
  recordColor(color: string, cellCount: number): void {
    if (cellCount <= 0) return;

    if (isBrightColor(color)) {
      this.brightColorCount += cellCount;
    }
    this.totalCellCount += cellCount;
  }

  /**
   * Records effect usage for a number of cells.
   *
   * @param type - Effect type (bold, dim, underline, blink, etc.)
   * @param cellCount - Number of cells using this effect
   */
  recordEffect(type: string, cellCount: number): void {
    if (cellCount <= 0) return;

    // Only count animated effects toward heat
    if (this.effectConfig.animatedEffects.has(type as EffectType)) {
      this.effectCount += cellCount;
    }
    this.totalCellCount += cellCount;
  }

  /**
   * Gets the current style usage statistics.
   *
   * @returns StyleUsage object with current counts
   */
  getUsage(): StyleUsage {
    return {
      brightColors: this.brightColorCount,
      effects: this.effectCount,
      totalCells: this.totalCellCount,
    };
  }

  /**
   * Resets all counters to zero.
   */
  clear(): void {
    this.brightColorCount = 0;
    this.effectCount = 0;
    this.totalCellCount = 0;
  }

  /**
   * Gets the configured animated effects.
   *
   * @returns Set of effect types considered animated
   */
  getAnimatedEffects(): Set<EffectType> {
    return new Set(this.effectConfig.animatedEffects);
  }
}
