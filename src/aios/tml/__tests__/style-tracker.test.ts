/**
 * Style Tracker Tests
 *
 * Tests for the StyleTracker class that tracks bright colors and animated effects.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { StyleTracker, StyleUsage, EffectType } from '../style-tracker';

describe('StyleTracker', () => {
  let tracker: StyleTracker;

  beforeEach(() => {
    tracker = new StyleTracker();
  });

  describe('basic recording and retrieval', () => {
    it('should start with zero usage', () => {
      const usage = tracker.getUsage();

      expect(usage.brightColors).toBe(0);
      expect(usage.effects).toBe(0);
      expect(usage.totalCells).toBe(0);
    });

    it('should record non-bright colors without incrementing brightColors', () => {
      tracker.recordColor('red', 10);
      tracker.recordColor('blue', 5);
      tracker.recordColor('black', 3);

      const usage = tracker.getUsage();
      expect(usage.brightColors).toBe(0);
      expect(usage.totalCells).toBe(18);
    });

    it('should record bright colors correctly', () => {
      tracker.recordColor('brightRed', 10);
      tracker.recordColor('brightBlue', 5);

      const usage = tracker.getUsage();
      expect(usage.brightColors).toBe(15);
      expect(usage.totalCells).toBe(15);
    });

    it('should handle mixed bright and non-bright colors', () => {
      tracker.recordColor('red', 5);
      tracker.recordColor('brightRed', 10);
      tracker.recordColor('blue', 3);
      tracker.recordColor('brightBlue', 7);

      const usage = tracker.getUsage();
      expect(usage.brightColors).toBe(17);
      expect(usage.totalCells).toBe(25);
    });
  });

  describe('bright color detection', () => {
    it('should detect named bright colors', () => {
      const brightColors = [
        'brightRed',
        'brightGreen',
        'brightYellow',
        'brightBlue',
        'brightMagenta',
        'brightCyan',
        'brightWhite',
      ];

      brightColors.forEach((color, index) => {
        const t = new StyleTracker();
        t.recordColor(color, index + 1);
        expect(t.getUsage().brightColors).toBe(index + 1);
      });
    });

    it('should not detect non-bright named colors', () => {
      const nonBrightColors = [
        'black',
        'red',
        'green',
        'yellow',
        'blue',
        'magenta',
        'cyan',
        'white',
        'gray',
        'grey',
      ];

      nonBrightColors.forEach((color) => {
        const t = new StyleTracker();
        t.recordColor(color, 5);
        expect(t.getUsage().brightColors).toBe(0);
      });
    });

    it('should detect bright hex colors', () => {
      // Bright yellow (#FFFF00)
      tracker.recordColor('#FFFF00', 5);
      expect(tracker.getUsage().brightColors).toBe(5);

      // Bright white (#FFFFFF)
      tracker.recordColor('#FFFFFF', 3);
      expect(tracker.getUsage().brightColors).toBe(8);
    });

    it('should not detect dark hex colors', () => {
      // Dark colors
      tracker.recordColor('#000000', 5); // Black
      tracker.recordColor('#330000', 3); // Dark red
      tracker.recordColor('#003300', 2); // Dark green

      expect(tracker.getUsage().brightColors).toBe(0);
    });

    it('should detect bright 256-color indices', () => {
      // Index 15 is bright white in standard ANSI
      tracker.recordColor('15', 10);
      expect(tracker.getUsage().brightColors).toBe(10);

      // Index 11 is bright yellow
      tracker.recordColor('11', 5);
      expect(tracker.getUsage().brightColors).toBe(15);
    });

    it('should not detect dark 256-color indices', () => {
      // Index 0 is black
      tracker.recordColor('0', 10);
      // Index 232 is very dark gray
      tracker.recordColor('232', 5);

      expect(tracker.getUsage().brightColors).toBe(0);
    });
  });

  describe('effect recording', () => {
    it('should record blink effect as animation', () => {
      tracker.recordEffect('blink', 10);

      const usage = tracker.getUsage();
      expect(usage.effects).toBe(10);
      expect(usage.totalCells).toBe(10);
    });

    it('should not record non-animated effects by default', () => {
      tracker.recordEffect('bold', 10);
      tracker.recordEffect('dim', 5);
      tracker.recordEffect('underline', 3);

      const usage = tracker.getUsage();
      expect(usage.effects).toBe(0);
      expect(usage.totalCells).toBe(18);
    });

    it('should handle mixed animated and non-animated effects', () => {
      tracker.recordEffect('blink', 10);
      tracker.recordEffect('bold', 5);
      tracker.recordEffect('underline', 3);

      const usage = tracker.getUsage();
      expect(usage.effects).toBe(10);
      expect(usage.totalCells).toBe(18);
    });

    it('should support custom animated effects configuration', () => {
      const customTracker = new StyleTracker({
        animatedEffects: new Set<EffectType>(['blink', 'bold']),
      });

      customTracker.recordEffect('blink', 5);
      customTracker.recordEffect('bold', 10);
      customTracker.recordEffect('underline', 3);

      const usage = customTracker.getUsage();
      expect(usage.effects).toBe(15);
    });
  });

  describe('accumulation across multiple records', () => {
    it('should accumulate bright color counts', () => {
      tracker.recordColor('brightRed', 5);
      tracker.recordColor('brightRed', 3);
      tracker.recordColor('brightBlue', 2);

      expect(tracker.getUsage().brightColors).toBe(10);
    });

    it('should accumulate effect counts', () => {
      tracker.recordEffect('blink', 5);
      tracker.recordEffect('blink', 3);

      expect(tracker.getUsage().effects).toBe(8);
    });

    it('should accumulate total cells correctly', () => {
      tracker.recordColor('red', 5);
      tracker.recordColor('brightRed', 3);
      tracker.recordEffect('blink', 2);
      tracker.recordEffect('bold', 4);

      const usage = tracker.getUsage();
      expect(usage.totalCells).toBe(14);
    });
  });

  describe('clear() reset functionality', () => {
    it('should reset all counters to zero', () => {
      tracker.recordColor('brightRed', 10);
      tracker.recordEffect('blink', 5);

      tracker.clear();

      const usage = tracker.getUsage();
      expect(usage.brightColors).toBe(0);
      expect(usage.effects).toBe(0);
      expect(usage.totalCells).toBe(0);
    });

    it('should allow recording after clear', () => {
      tracker.recordColor('brightRed', 10);
      tracker.clear();
      tracker.recordColor('brightBlue', 5);

      expect(tracker.getUsage().brightColors).toBe(5);
    });
  });

  describe('edge cases', () => {
    it('should handle zero cell counts', () => {
      tracker.recordColor('brightRed', 0);
      tracker.recordEffect('blink', 0);

      const usage = tracker.getUsage();
      expect(usage.brightColors).toBe(0);
      expect(usage.effects).toBe(0);
      expect(usage.totalCells).toBe(0);
    });

    it('should handle negative cell counts gracefully', () => {
      tracker.recordColor('brightRed', -5);
      tracker.recordEffect('blink', -3);

      const usage = tracker.getUsage();
      expect(usage.brightColors).toBe(0);
      expect(usage.effects).toBe(0);
    });

    it('should handle empty color strings', () => {
      tracker.recordColor('', 5);
      expect(tracker.getUsage().brightColors).toBe(0);
    });

    it('should handle unknown effect types', () => {
      // @ts-expect-error Testing unknown effect type
      tracker.recordEffect('unknown', 5);
      expect(tracker.getUsage().effects).toBe(0);
    });
  });

  describe('getAnimatedEffects', () => {
    it('should return default animated effects', () => {
      const effects = tracker.getAnimatedEffects();
      expect(effects.has('blink')).toBe(true);
      expect(effects.has('bold')).toBe(false);
    });

    it('should return custom animated effects', () => {
      const customTracker = new StyleTracker({
        animatedEffects: new Set<EffectType>(['blink', 'bold', 'reverse']),
      });

      const effects = customTracker.getAnimatedEffects();
      expect(effects.has('blink')).toBe(true);
      expect(effects.has('bold')).toBe(true);
      expect(effects.has('reverse')).toBe(true);
      expect(effects.has('underline')).toBe(false);
    });
  });
});
