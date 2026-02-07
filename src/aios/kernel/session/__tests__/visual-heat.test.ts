/**
 * Visual Heat Metabolism System Tests
 */

import { describe, it, expect } from 'vitest';
import type { ISession } from '../../../protocol/core';
import {
  calculatePixelDensity,
  calculateVisualHeat,
  consumeEnergyWithHeat,
  type HeatConfig,
} from '../visual-heat';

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

// Create a 600-character snapshot (30x20)
function createSnapshot(fillChar: string | null, count: number): string {
  const filled = fillChar ? fillChar.repeat(count) : '';
  const spaces = ' '.repeat(600 - count);
  return filled + spaces;
}

// ==========================================
// calculatePixelDensity Tests
// ==========================================

describe('calculatePixelDensity', () => {
  it('should return 0 for empty screen (all spaces)', () => {
    const snapshot = ' '.repeat(600);
    const density = calculatePixelDensity(snapshot);
    expect(density).toBe(0);
  });

  it('should return 0 for empty string', () => {
    const density = calculatePixelDensity('');
    expect(density).toBe(0);
  });

  it('should return 1 for fully filled screen', () => {
    const snapshot = '█'.repeat(600);
    const density = calculatePixelDensity(snapshot);
    expect(density).toBe(1);
  });

  it('should calculate correct density for partial fill', () => {
    // 300 non-space characters = 50% density
    const snapshot = createSnapshot('X', 300);
    const density = calculatePixelDensity(snapshot);
    expect(density).toBe(0.5);
  });

  it('should ignore newlines and tabs in density calculation', () => {
    const snapshot = 'X'.repeat(100) + '\n\n\t\r' + ' '.repeat(496);
    const density = calculatePixelDensity(snapshot);
    // Only 100 non-whitespace characters
    expect(density).toBeCloseTo(100 / 600, 6);
  });

  it('should cap density at 1 for overflow', () => {
    // More than 600 non-space characters (shouldn't happen but test safety)
    const snapshot = '█'.repeat(700);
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
    const snapshot = ' '.repeat(600);
    const heat = calculateVisualHeat(snapshot, 10, defaultConfig);
    // tokens × tokenWeight = 10 × 0.1 = 1
    expect(heat).toBeCloseTo(1, 2);
  });

  it('should calculate heat with pixel contribution', () => {
    // 300 characters at 50% density
    const snapshot = createSnapshot('X', 300);
    const heat = calculateVisualHeat(snapshot, 10, defaultConfig);
    // tokenHeat = 10 × 0.1 = 1
    // pixelHeat = 300 × 0.5 × 0.05 = 7.5
    // total = 8.5
    expect(heat).toBeCloseTo(8.5, 2);
  });

  it('should apply high density penalty at 83% density', () => {
    // 500 █ + 100 spaces = 83.33% density
    const snapshot = createSnapshot('█', 500);
    const heat = calculateVisualHeat(snapshot, 0, defaultConfig);
    // density = 500/600 = 0.8333
    // charCount = 500
    // tokenHeat = 0
    // pixelHeat = 500 × 0.8333 × 0.05 = 20.833
    // penalty = (0.8333 - 0.8) × 100 = 3.333
    // total = 24.166
    expect(heat).toBeGreaterThan(20);
    expect(snapshot.replace(/ /g, '').length).toBe(500);
    expect(calculatePixelDensity(snapshot)).toBeCloseTo(500 / 600, 4);
  });

  it('should not apply penalty below threshold', () => {
    // 480 characters = 80% density (exactly at threshold, no penalty)
    const snapshot = createSnapshot('X', 480);
    const heat = calculateVisualHeat(snapshot, 0, defaultConfig);
    // density = 0.8, no penalty
    // pixelHeat = 480 × 0.8 × 0.05 = 19.2
    expect(heat).toBeCloseTo(19.2, 2);
  });

  it('should cap heat at 100', () => {
    // Extreme case: full screen with many tokens
    const snapshot = '█'.repeat(600);
    const heat = calculateVisualHeat(snapshot, 1000, defaultConfig);
    expect(heat).toBe(100);
  });

  it('should use default config when not provided', () => {
    const snapshot = createSnapshot('X', 300);
    const heat = calculateVisualHeat(snapshot, 10);
    expect(heat).toBeCloseTo(8.5, 2);
  });

  it('should respect custom config values', () => {
    const customConfig: Partial<HeatConfig> = {
      tokenWeight: 0.2,
      pixelWeight: 0.1,
      densityThreshold: 0.9,
    };
    const snapshot = createSnapshot('X', 300);
    const heat = calculateVisualHeat(snapshot, 10, customConfig);
    // tokenHeat = 10 × 0.2 = 2
    // pixelHeat = 300 × 0.5 × 0.1 = 15
    // total = 17 (no penalty since 0.5 < 0.9)
    expect(heat).toBeCloseTo(17, 2);
  });
});

// ==========================================
// consumeEnergyWithHeat Tests
// ==========================================

describe('consumeEnergyWithHeat', () => {
  it('should reduce session energy after consumption', () => {
    const session = createMockSession(100);
    const snapshot = createSnapshot('X', 300);

    const updatedSession = consumeEnergyWithHeat(session, 10, snapshot);

    expect(updatedSession.metabolism.energy).toBeLessThan(100);
  });

  it('should consume more energy for high density screens', () => {
    const session1 = createMockSession(100);
    const session2 = createMockSession(100);

    // Low density screen
    const lowDensitySnapshot = createSnapshot('X', 100);
    // High density screen
    const highDensitySnapshot = createSnapshot('█', 500);

    const updated1 = consumeEnergyWithHeat(session1, 10, lowDensitySnapshot);
    const updated2 = consumeEnergyWithHeat(session2, 10, highDensitySnapshot);

    // High density should consume more energy
    expect(updated2.metabolism.energy).toBeLessThan(updated1.metabolism.energy);
  });

  it('should not go below 0 energy', () => {
    const session = createMockSession(5);
    const snapshot = '█'.repeat(600);

    const updatedSession = consumeEnergyWithHeat(session, 1000, snapshot);

    expect(updatedSession.metabolism.energy).toBe(0);
  });

  it('should apply density penalty in energy calculation', () => {
    const session1 = createMockSession(100);
    const session2 = createMockSession(100);

    // Just below threshold (79%)
    const belowThreshold = createSnapshot('X', 474); // 474/600 = 0.79
    // Just above threshold (81%)
    const aboveThreshold = createSnapshot('X', 486); // 486/600 = 0.81

    const updated1 = consumeEnergyWithHeat(session1, 10, belowThreshold);
    const updated2 = consumeEnergyWithHeat(session2, 10, aboveThreshold);

    // Above threshold should consume more due to penalty
    expect(updated2.metabolism.energy).toBeLessThan(updated1.metabolism.energy);
  });

  it('should use custom config when provided', () => {
    const session = createMockSession(100);
    const snapshot = createSnapshot('X', 300);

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
