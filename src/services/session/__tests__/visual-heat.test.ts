/**
 * Visual Heat Metabolism System Tests
 */

import type { ISession } from '@/schemas/core';
import {
  calculatePixelDensity,
  calculateVisualHeat,
  consumeEnergyWithHeat,
  calculateStyleHeat,
  calculateVisualHeatWithStyle,
  type HeatConfig,
  type StyleHeatConfig,
} from '@/services/session/visual-heat';
import type { StyleUsage } from '@/services/tml/style-tracker';

// ==========================================
// Test Helpers
// ==========================================

function createMockSession(energy: number = 100): ISession {
  return {
    id: 'test-session',
    mode: { type: 'ROOT', view: 'dashboard' },
    metabolism: {
      energy,
      heat: 0,
      load: 0,
    },
    ui: {
      root: { type: 'box', props: {} },
      lastUpdated: Date.now(),
    },
    history: [],
    context: {},
    turnCount: 0,
  };
}

// Create a 3200-character snapshot (80x40) - matches TERMINAL.CELLS in constants.ts
function createSnapshot(fillChar: string | null, count: number): string {
  const filled = fillChar ? fillChar.repeat(count) : '';
  const spaces = ' '.repeat(3200 - count);
  return filled + spaces;
}

// ==========================================
// calculatePixelDensity Tests
// ==========================================

describe('calculatePixelDensity', () => {
  it('should return 0 for empty screen (all spaces)', () => {
    const snapshot = ' '.repeat(3200);
    const density = calculatePixelDensity(snapshot);
    expect(density).toBe(0);
  });

  it('should return 0 for empty string', () => {
    const density = calculatePixelDensity('');
    expect(density).toBe(0);
  });

  it('should return 1 for fully filled screen', () => {
    const snapshot = '█'.repeat(3200);
    const density = calculatePixelDensity(snapshot);
    expect(density).toBe(1);
  });

  it('should calculate correct density for partial fill', () => {
    // 1600 non-space characters = 50% density
    const snapshot = createSnapshot('X', 1600);
    const density = calculatePixelDensity(snapshot);
    expect(density).toBe(0.5);
  });

  it('should ignore newlines and tabs in density calculation', () => {
    const snapshot = 'X'.repeat(100) + '\n\n\t\r' + ' '.repeat(3096);
    const density = calculatePixelDensity(snapshot);
    // Only 100 non-whitespace characters out of 3200
    expect(density).toBeCloseTo(100 / 3200, 6);
  });

  it('should cap density at 1 for overflow', () => {
    // More than 3200 non-space characters (shouldn't happen but test safety)
    const snapshot = '█'.repeat(3500);
    const density = calculatePixelDensity(snapshot);
    expect(density).toBe(1);
  });
});

// ==========================================
// calculateVisualHeat Tests
// ==========================================

describe('calculateVisualHeat', () => {
  const defaultConfig: HeatConfig = {
    tokenWeight: 0.1,
    pixelWeight: 0.05,
    densityThreshold: 0.8,
  };

  it('should calculate base heat for empty screen with tokens', () => {
    const snapshot = ' '.repeat(3200);
    const heat = calculateVisualHeat(snapshot, 10, defaultConfig);
    // tokens × tokenWeight = 10 × 0.1 = 1
    expect(heat).toBeCloseTo(1, 2);
  });

  it('should calculate heat with pixel contribution', () => {
    // 1600 characters at 50% density
    const snapshot = createSnapshot('X', 1600);
    const heat = calculateVisualHeat(snapshot, 10, defaultConfig);
    // tokenHeat = 10 × 0.1 = 1
    // pixelHeat = 1600 × 0.5 × 0.05 = 40
    // total = 41
    expect(heat).toBeCloseTo(41, 2);
  });

  it('should apply high density penalty at 83% density', () => {
    // 2667 █ + 533 spaces = 83.33% density
    const snapshot = createSnapshot('█', 2667);
    const heat = calculateVisualHeat(snapshot, 0, defaultConfig);
    // density = 2667/3200 = 0.8333
    // charCount = 2667
    // tokenHeat = 0
    // pixelHeat = 2667 × 0.8333 × 0.05 = 111.1
    // penalty = (0.8333 - 0.8) × 100 = 3.333
    // total = 114.4 (capped at 100)
    expect(heat).toBe(100);
    expect(snapshot.replace(/ /g, '').length).toBe(2667);
    expect(calculatePixelDensity(snapshot)).toBeCloseTo(2667 / 3200, 4);
  });

  it('should not apply penalty below threshold', () => {
    // 2560 characters = 80% density (exactly at threshold, no penalty)
    const snapshot = createSnapshot('X', 2560);
    const heat = calculateVisualHeat(snapshot, 0, defaultConfig);
    // density = 0.8, no penalty
    // pixelHeat = 2560 × 0.8 × 0.05 = 102.4 (capped at 100)
    expect(heat).toBe(100);
  });

  it('should cap heat at 100', () => {
    // Extreme case: full screen with many tokens
    const snapshot = '█'.repeat(3200);
    const heat = calculateVisualHeat(snapshot, 1000, defaultConfig);
    expect(heat).toBe(100);
  });

  it('should use default config when not provided', () => {
    const snapshot = createSnapshot('X', 1600);
    const heat = calculateVisualHeat(snapshot, 10);
    expect(heat).toBeCloseTo(41, 2);
  });

  it('should respect custom config values', () => {
    const customConfig: Partial<HeatConfig> = {
      tokenWeight: 0.2,
      pixelWeight: 0.1,
      densityThreshold: 0.9,
    };
    const snapshot = createSnapshot('X', 1600);
    const heat = calculateVisualHeat(snapshot, 10, customConfig);
    // tokenHeat = 10 × 0.2 = 2
    // pixelHeat = 1600 × 0.5 × 0.1 = 80
    // total = 82 (no penalty since 0.5 < 0.9)
    expect(heat).toBeCloseTo(82, 2);
  });
});

// ==========================================
// consumeEnergyWithHeat Tests
// ==========================================

describe('consumeEnergyWithHeat', () => {
  it('should reduce session energy after consumption', () => {
    const session = createMockSession(100);
    const snapshot = createSnapshot('X', 1600);

    const updatedSession = consumeEnergyWithHeat(session, 10, snapshot);

    expect(updatedSession.metabolism.energy).toBeLessThan(100);
  });

  it('should consume more energy for high density screens', () => {
    const session1 = createMockSession(100);
    const session2 = createMockSession(100);

    // Low density screen
    const lowDensitySnapshot = createSnapshot('X', 500);
    // High density screen
    const highDensitySnapshot = createSnapshot('█', 2667);

    const updated1 = consumeEnergyWithHeat(session1, 10, lowDensitySnapshot);
    const updated2 = consumeEnergyWithHeat(session2, 10, highDensitySnapshot);

    // High density should consume more energy
    expect(updated2.metabolism.energy).toBeLessThan(updated1.metabolism.energy);
  });

  it('should not go below 0 energy', () => {
    const session = createMockSession(5);
    const snapshot = '█'.repeat(3200);

    const updatedSession = consumeEnergyWithHeat(session, 1000, snapshot);

    expect(updatedSession.metabolism.energy).toBe(0);
  });

  it('should apply density penalty in energy calculation', () => {
    const session1 = createMockSession(100);
    const session2 = createMockSession(100);

    // Just below threshold (79%)
    const belowThreshold = createSnapshot('X', 2528); // 2528/3200 = 0.79
    // Just above threshold (81%)
    const aboveThreshold = createSnapshot('X', 2592); // 2592/3200 = 0.81

    const updated1 = consumeEnergyWithHeat(session1, 10, belowThreshold);
    const updated2 = consumeEnergyWithHeat(session2, 10, aboveThreshold);

    // Above threshold should consume more due to penalty
    expect(updated2.metabolism.energy).toBeLessThan(updated1.metabolism.energy);
  });

  it('should use custom config when provided', () => {
    const session = createMockSession(100);
    const snapshot = createSnapshot('X', 1600);

    const customConfig: Partial<HeatConfig> = {
      tokenWeight: 0.5, // Higher token weight
      pixelWeight: 0.2, // Higher pixel weight
    };

    const updated = consumeEnergyWithHeat(session, 10, snapshot, customConfig);

    // With higher weights, energy should be lower
    const defaultUpdated = consumeEnergyWithHeat(createMockSession(100), 10, snapshot);
    expect(updated.metabolism.energy).toBeLessThan(defaultUpdated.metabolism.energy);
  });
});

// ==========================================
// calculateStyleHeat Tests
// ==========================================

describe('calculateStyleHeat', () => {
  const defaultStyleConfig: StyleHeatConfig = {
    tokenWeight: 0.1,
    pixelWeight: 0.05,
    densityThreshold: 0.8,
    colorPenalty: 2,
    effectPenalty: 5,
  };

  it('should return 0 for empty style usage', () => {
    const styleUsage: StyleUsage = {
      brightColors: 0,
      effects: 0,
      totalCells: 0,
    };
    const heat = calculateStyleHeat(styleUsage, defaultStyleConfig);
    expect(heat).toBe(0);
  });

  it('should calculate heat from bright colors only', () => {
    const styleUsage: StyleUsage = {
      brightColors: 10,
      effects: 0,
      totalCells: 10,
    };
    const heat = calculateStyleHeat(styleUsage, defaultStyleConfig);
    // 10 bright colors × 2 penalty = 20
    expect(heat).toBe(20);
  });

  it('should calculate heat from effects only', () => {
    const styleUsage: StyleUsage = {
      brightColors: 0,
      effects: 5,
      totalCells: 5,
    };
    const heat = calculateStyleHeat(styleUsage, defaultStyleConfig);
    // 5 effects × 5 penalty = 25
    expect(heat).toBe(25);
  });

  it('should calculate combined heat from colors and effects', () => {
    const styleUsage: StyleUsage = {
      brightColors: 10,
      effects: 5,
      totalCells: 15,
    };
    const heat = calculateStyleHeat(styleUsage, defaultStyleConfig);
    // (10 × 2) + (5 × 5) = 20 + 25 = 45
    expect(heat).toBe(45);
  });

  it('should use default config when not provided', () => {
    const styleUsage: StyleUsage = {
      brightColors: 5,
      effects: 2,
      totalCells: 7,
    };
    const heat = calculateStyleHeat(styleUsage);
    // (5 × 2) + (2 × 5) = 10 + 10 = 20
    expect(heat).toBe(20);
  });

  it('should respect custom color penalty', () => {
    const styleUsage: StyleUsage = {
      brightColors: 10,
      effects: 0,
      totalCells: 10,
    };
    const customConfig: Partial<StyleHeatConfig> = {
      colorPenalty: 5, // Higher penalty
    };
    const heat = calculateStyleHeat(styleUsage, customConfig);
    // 10 × 5 = 50
    expect(heat).toBe(50);
  });

  it('should respect custom effect penalty', () => {
    const styleUsage: StyleUsage = {
      brightColors: 0,
      effects: 10,
      totalCells: 10,
    };
    const customConfig: Partial<StyleHeatConfig> = {
      effectPenalty: 10, // Higher penalty
    };
    const heat = calculateStyleHeat(styleUsage, customConfig);
    // 10 × 10 = 100
    expect(heat).toBe(100);
  });

  it('should allow zero penalties', () => {
    const styleUsage: StyleUsage = {
      brightColors: 100,
      effects: 100,
      totalCells: 200,
    };
    const customConfig: Partial<StyleHeatConfig> = {
      colorPenalty: 0,
      effectPenalty: 0,
    };
    const heat = calculateStyleHeat(styleUsage, customConfig);
    expect(heat).toBe(0);
  });
});

// ==========================================
// calculateVisualHeatWithStyle Tests
// ==========================================

describe('calculateVisualHeatWithStyle', () => {
  const defaultStyleConfig: StyleHeatConfig = {
    tokenWeight: 0.1,
    pixelWeight: 0.05,
    densityThreshold: 0.8,
    colorPenalty: 2,
    effectPenalty: 5,
  };

  it('should calculate base heat when no style usage', () => {
    const snapshot = createSnapshot('X', 300);
    const styleUsage: StyleUsage = {
      brightColors: 0,
      effects: 0,
      totalCells: 0,
    };
    const heat = calculateVisualHeatWithStyle(snapshot, 10, styleUsage, defaultStyleConfig);
    // Should equal base heat: tokenHeat (1) + pixelHeat (7.5) = 8.5
    expect(heat).toBeCloseTo(8.5, 2);
  });

  it('should add style heat to base heat', () => {
    const snapshot = createSnapshot('X', 300);
    const styleUsage: StyleUsage = {
      brightColors: 5,
      effects: 2,
      totalCells: 7,
    };
    const heat = calculateVisualHeatWithStyle(snapshot, 10, styleUsage, defaultStyleConfig);
    // baseHeat = 8.5
    // styleHeat = (5 × 2) + (2 × 5) = 20
    // total = 28.5
    expect(heat).toBeCloseTo(28.5, 2);
  });

  it('should cap heat at 100', () => {
    const snapshot = '█'.repeat(600);
    const styleUsage: StyleUsage = {
      brightColors: 50,
      effects: 20,
      totalCells: 70,
    };
    const heat = calculateVisualHeatWithStyle(snapshot, 100, styleUsage, defaultStyleConfig);
    expect(heat).toBe(100);
  });

  it('should use default config when not provided', () => {
    const snapshot = createSnapshot('X', 300);
    const styleUsage: StyleUsage = {
      brightColors: 5,
      effects: 2,
      totalCells: 7,
    };
    const heat = calculateVisualHeatWithStyle(snapshot, 10, styleUsage);
    // Same calculation as with explicit defaults
    expect(heat).toBeCloseTo(28.5, 2);
  });

  it('should handle high style heat with low base heat', () => {
    const snapshot = ' '.repeat(600); // Empty screen, low base heat
    const styleUsage: StyleUsage = {
      brightColors: 20,
      effects: 10,
      totalCells: 30,
    };
    const heat = calculateVisualHeatWithStyle(snapshot, 0, styleUsage, defaultStyleConfig);
    // baseHeat = 0 (no tokens, empty screen)
    // styleHeat = (20 × 2) + (10 × 5) = 40 + 50 = 90
    expect(heat).toBe(90);
  });
});

// ==========================================
// Energy vs Heat Separation Tests
// ==========================================

describe('Energy vs Heat separation', () => {
  it('should not affect energy calculation when using style heat', () => {
    const session1 = createMockSession(100);
    const session2 = createMockSession(100);

    const snapshot = createSnapshot('X', 100);
    const tokens = 10;

    // Both sessions use same snapshot and tokens
    const updated1 = consumeEnergyWithHeat(session1, tokens, snapshot);

    // Create style usage that would add significant heat
    const styleUsage: StyleUsage = {
      brightColors: 50,
      effects: 20,
      totalCells: 70,
    };

    // Calculate heat with style (but energy function doesn't use style)
    const heatWithStyle = calculateVisualHeatWithStyle(snapshot, tokens, styleUsage);
    const heatWithoutStyle = calculateVisualHeat(snapshot, tokens);

    // Heat should be different
    expect(heatWithStyle).toBeGreaterThan(heatWithoutStyle);

    // But energy consumption should be the same (style doesn't affect energy)
    const updated2 = consumeEnergyWithHeat(session2, tokens, snapshot);
    expect(updated2.metabolism.energy).toBe(updated1.metabolism.energy);
  });

  it('should verify energy only depends on tokens, not style', () => {
    const session = createMockSession(100);
    const snapshot = ' '.repeat(600); // Empty screen

    // Use many tokens
    const updated = consumeEnergyWithHeat(session, 50, snapshot);

    // Energy consumed should only be based on tokens
    // baseEnergy = 50 × 0.1 = 5
    // heatEnergy = minimal (empty screen)
    expect(updated.metabolism.energy).toBeGreaterThan(90);
    expect(updated.metabolism.energy).toBeLessThan(100);
  });
});
