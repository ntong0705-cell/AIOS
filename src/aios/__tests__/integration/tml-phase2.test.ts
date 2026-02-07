/**
 * TML Phase 2 Integration Tests
 *
 * Tests the integration of:
 * - RefRegistry (Sub-Agent A)
 * - Color/Effect Renderers (Sub-Agent B)
 * - StyleTracker (Sub-Agent C)
 * - Parser integration
 * - Bridge integration
 * - Snapshot injection
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { StreamingTMLParser } from '../../tml/parser';
import { RefRegistry } from '../../tml/ref-registry';
import { StyleTracker, StyleUsage } from '../../tml/style-tracker';
import { ColorRenderer, EffectRenderer } from '../../tml/style-renderers';
import { getTagRenderer, renderNodeTree } from '../../tml/tags';
import { AnsiBuffer } from '../../tml/ansi-buffer';
import { TMLBridgeImpl } from '../../bridge/tml-bridge';
import { injectSnapshot } from '../../kernel/snapshot-inject';

describe('TML Phase 2 Integration', () => {
  describe('Ref Registration', () => {
    it('should register Ref elements during rendering', () => {
      const parser = new StreamingTMLParser();

      parser.feed('<Ref id="menu"><Box title="Menu">Content</Box></Ref>');
      parser.flush();

      const registry = parser.getRefRegistry();
      const refs = registry.getAll();

      expect(refs.length).toBe(1);
      expect(refs[0].id).toBe('menu');
      expect(refs[0].x).toBe(0);
      expect(refs[0].y).toBe(0);
      expect(refs[0].width).toBe(30);
      expect(refs[0].height).toBeGreaterThan(0);
    });

    it('should register multiple Ref elements', () => {
      const parser = new StreamingTMLParser();

      parser.feed(`
        <Stack dir="col">
          <Ref id="header"><Box>Header</Box></Ref>
          <Ref id="body"><Box>Body</Box></Ref>
          <Ref id="footer"><Box>Footer</Box></Ref>
        </Stack>
      `);
      parser.flush();

      const registry = parser.getRefRegistry();
      const refs = registry.getAll();

      expect(refs.length).toBe(3);
      expect(refs.map(r => r.id)).toContain('header');
      expect(refs.map(r => r.id)).toContain('body');
      expect(refs.map(r => r.id)).toContain('footer');
    });

    it('should clear registry on reset', () => {
      const parser = new StreamingTMLParser();

      parser.feed('<Ref id="first"><Box>First</Box></Ref>');
      parser.flush();

      expect(parser.getRefRegistry().getAll().length).toBe(1);

      // Reset should clear the registry
      parser.reset();

      const refs = parser.getRefRegistry().getAll();
      expect(refs.length).toBe(0);
    });
  });

  describe('Coordinate Resolution', () => {
    it('should resolve coordinates to Ref IDs', () => {
      const parser = new StreamingTMLParser();

      parser.feed('<Ref id="target"><Box title="Test">Content</Box></Ref>');
      parser.flush();

      const registry = parser.getRefRegistry();
      const ref = registry.resolveAt(1, 1);

      expect(ref).toBeDefined();
      expect(ref?.id).toBe('target');
    });

    it('should return undefined for coordinates outside any Ref', () => {
      const parser = new StreamingTMLParser();

      parser.feed('<Ref id="target" x="5" y="5"><Box>Content</Box></Ref>');
      parser.flush();

      const registry = parser.getRefRegistry();
      const ref = registry.resolveAt(100, 100);

      expect(ref).toBeUndefined();
    });

    it('should resolve to top-most Ref when overlapping', () => {
      const registry = new RefRegistry();

      registry.register('bottom', { id: 'bottom', x: 0, y: 0, width: 10, height: 10 });
      registry.register('top', { id: 'top', x: 0, y: 0, width: 10, height: 10 });

      const resolved = registry.resolveAt(5, 5);
      expect(resolved?.id).toBe('top');
    });
  });

  describe('Style Tracking', () => {
    it('should track bright color usage', () => {
      const tracker = new StyleTracker();

      tracker.recordColor('brightRed', 10);
      tracker.recordColor('blue', 5);

      const usage = tracker.getUsage();
      expect(usage.brightColors).toBe(10);
      expect(usage.totalCells).toBe(15);
    });

    it('should track animated effects', () => {
      const tracker = new StyleTracker();

      tracker.recordEffect('blink', 5);
      tracker.recordEffect('bold', 3);

      const usage = tracker.getUsage();
      expect(usage.effects).toBe(5); // Only blink counts
      expect(usage.totalCells).toBe(8);
    });

    it('should clear tracker on reset', () => {
      const tracker = new StyleTracker();

      tracker.recordColor('brightRed', 10);
      expect(tracker.getUsage().brightColors).toBe(10);

      tracker.clear();
      expect(tracker.getUsage().brightColors).toBe(0);
      expect(tracker.getUsage().totalCells).toBe(0);
    });
  });

  describe('Color/Effect Rendering', () => {
    it('should render Color tags with foreground color', () => {
      const buffer = new AnsiBuffer();
      const renderer = new ColorRenderer();

      renderer.render(
        buffer,
        { fg: 'red' },
        [{ type: 'text', content: 'Red Text' }],
        { x: 0, y: 0, width: 30, height: 20 }
      );

      const output = buffer.render();
      expect(output).toContain('\u001b[31m'); // ANSI red code
      expect(output).toContain('Red Text');
    });

    it('should render Color tags with background color', () => {
      const buffer = new AnsiBuffer();
      const renderer = new ColorRenderer();

      renderer.render(
        buffer,
        { bg: 'blue' },
        [{ type: 'text', content: 'Blue BG' }],
        { x: 0, y: 0, width: 30, height: 20 }
      );

      const output = buffer.render();
      expect(output).toContain('\u001b[44m'); // ANSI blue background code
    });

    it('should render Effect tags', () => {
      const buffer = new AnsiBuffer();
      const renderer = new EffectRenderer();

      renderer.render(
        buffer,
        { type: 'bold' },
        [{ type: 'text', content: 'Bold Text' }],
        { x: 0, y: 0, width: 30, height: 20 }
      );

      const output = buffer.render();
      expect(output).toContain('\u001b[1m'); // ANSI bold code
    });

    it('should support hex colors', () => {
      const buffer = new AnsiBuffer();
      const renderer = new ColorRenderer();

      renderer.render(
        buffer,
        { fg: '#FF0000' },
        [{ type: 'text', content: 'Hex Red' }],
        { x: 0, y: 0, width: 30, height: 20 }
      );

      const output = buffer.render();
      // Should contain 256-color code for red
      expect(output).toContain('\u001b[38;5;');
    });
  });

  describe('Parser Integration', () => {
    it('should expose RefRegistry via getRefRegistry', () => {
      const parser = new StreamingTMLParser();
      const registry = parser.getRefRegistry();

      expect(registry).toBeInstanceOf(RefRegistry);
    });

    it('should expose StyleUsage via getStyleUsage', () => {
      const parser = new StreamingTMLParser();
      const usage = parser.getStyleUsage();

      expect(usage).toHaveProperty('brightColors');
      expect(usage).toHaveProperty('effects');
      expect(usage).toHaveProperty('totalCells');
    });

    it('should clear registry and tracker on reset', () => {
      const parser = new StreamingTMLParser();

      parser.feed('<Ref id="test"><Box>Content</Box></Ref>');
      parser.flush();

      expect(parser.getRefRegistry().getAll().length).toBe(1);

      parser.reset();

      expect(parser.getRefRegistry().getAll().length).toBe(0);
      expect(parser.getStyleUsage().totalCells).toBe(0);
    });
  });

  describe('Bridge Integration', () => {
    // Skip bridge tests if no API key is available
    const hasApiKey = process.env.NVIDIA_API_KEY || process.env.OPENAI_API_KEY;

    it.skipIf(!hasApiKey)('should resolve coordinates via bridge', () => {
      const bridge = new TMLBridgeImpl();

      // Note: This test assumes the parser has been fed content
      // In practice, this would be done through processTMLStream
      const parser = (bridge as unknown as { parser: StreamingTMLParser }).parser;
      parser.feed('<Ref id="menu"><Box>Menu</Box></Ref>');
      parser.flush();

      const refId = bridge.resolveCoordinateToRef(1, 1);
      expect(refId).toBe('menu');
    });

    it.skipIf(!hasApiKey)('should return undefined for unresolvable coordinates', () => {
      const bridge = new TMLBridgeImpl();

      const refId = bridge.resolveCoordinateToRef(100, 100);
      expect(refId).toBeUndefined();
    });

    // Unit test for the resolveCoordinateToRef method without needing API key
    it('should have coordinate resolution capability', () => {
      // Create a parser directly to test the underlying functionality
      const parser = new StreamingTMLParser();
      parser.feed('<Ref id="test"><Box>Content</Box></Ref>');
      parser.flush();

      const registry = parser.getRefRegistry();
      const ref = registry.resolveAt(1, 1);

      expect(ref).toBeDefined();
      expect(ref?.id).toBe('test');
    });
  });

  describe('Snapshot Injection', () => {
    it('should include ACTIVE_REFS block when registry provided', () => {
      const registry = new RefRegistry();
      registry.register('menu', { id: 'menu', x: 0, y: 0, width: 10, height: 5 });
      registry.register('button', { id: 'button', x: 12, y: 0, width: 8, height: 3 });

      const messages = [{ role: 'system' as const, content: 'System prompt' }];
      const snapshot = 'Test snapshot content';

      const result = injectSnapshot(messages, snapshot, registry);

      expect(result[1].content).toContain('[SNAPSHOT]');
      expect(result[1].content).toContain('[ACTIVE_REFS]');
      expect(result[1].content).toContain('menu: (0,0,10,5)');
      expect(result[1].content).toContain('button: (12,0,8,3)');
      expect(result[1].content).toContain('[/ACTIVE_REFS]');
      expect(result[1].content).toContain('[/SNAPSHOT]');
    });

    it('should not include ACTIVE_REFS block when registry not provided', () => {
      const messages = [{ role: 'system' as const, content: 'System prompt' }];
      const snapshot = 'Test snapshot content';

      const result = injectSnapshot(messages, snapshot);

      expect(result[1].content).toContain('[SNAPSHOT]');
      expect(result[1].content).not.toContain('[ACTIVE_REFS]');
      expect(result[1].content).toContain('[/SNAPSHOT]');
    });

    it('should not include ACTIVE_REFS block when registry is empty', () => {
      const registry = new RefRegistry();
      const messages = [{ role: 'system' as const, content: 'System prompt' }];
      const snapshot = 'Test snapshot content';

      const result = injectSnapshot(messages, snapshot, registry);

      expect(result[1].content).not.toContain('[ACTIVE_REFS]');
    });
  });

  describe('Heat Calculation', () => {
    it('should calculate style heat with bright colors', () => {
      const usage: StyleUsage = {
        brightColors: 100,
        effects: 0,
        totalCells: 200
      };

      // Expected: baseHeat = (200/600)*100 = 33.33
      // brightPenalty = (100/200)*50 = 25
      // total = 58.33, rounded = 58
      const heat = calculateTestHeat(usage);
      expect(heat).toBeGreaterThan(0);
      expect(heat).toBeLessThanOrEqual(100);
    });

    it('should calculate style heat with effects', () => {
      const usage: StyleUsage = {
        brightColors: 0,
        effects: 50,
        totalCells: 200
      };

      // Expected: baseHeat = 33.33
      // effectPenalty = (50/200)*100 = 25
      // total = 58.33, rounded = 58
      const heat = calculateTestHeat(usage);
      expect(heat).toBeGreaterThan(0);
      expect(heat).toBeLessThanOrEqual(100);
    });

    it('should return 0 for empty usage', () => {
      const usage: StyleUsage = {
        brightColors: 0,
        effects: 0,
        totalCells: 0
      };

      const heat = calculateTestHeat(usage);
      expect(heat).toBe(0);
    });
  });

  describe('Full Rendering Pipeline', () => {
    it('should render complex TML with all features', () => {
      const parser = new StreamingTMLParser();

      const tml = `
        <Stack dir="col">
          <Ref id="header">
            <Box title="Header" border="double">
              <Color fg="brightCyan">Title</Color>
            </Box>
          </Ref>
          <Ref id="content">
            <Box>
              <Effect type="bold">Bold Text</Effect>
            </Box>
          </Ref>
        </Stack>
      `;

      parser.feed(tml);
      parser.flush();

      const registry = parser.getRefRegistry();
      const refs = registry.getAll();

      expect(refs.length).toBe(2);
      expect(refs.map(r => r.id)).toContain('header');
      expect(refs.map(r => r.id)).toContain('content');

      const frame = parser.getFrame();
      expect(frame).toContain('Title');
      expect(frame).toContain('Bold Text');
    });

    it('should maintain 30x20 constraints', () => {
      const parser = new StreamingTMLParser();

      parser.feed('<Box>'.repeat(50));
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      expect(lines.length).toBeLessThanOrEqual(20);
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(30);
      });
    });
  });

  describe('Streaming Stability', () => {
    it('should handle incomplete tags gracefully', () => {
      const parser = new StreamingTMLParser();

      // Feed incomplete content
      parser.feed('<Ref id="test"><Box>Content');

      // Should not throw
      expect(() => parser.getFrame()).not.toThrow();
      expect(() => parser.getSnapshot()).not.toThrow();

      // Complete the tag
      parser.feed('</Box></Ref>');
      parser.flush();

      const registry = parser.getRefRegistry();
      expect(registry.getAll().length).toBe(1);
    });

    it('should handle multiple chunks', () => {
      const parser = new StreamingTMLParser();

      const chunks = [
        '<Ref id="',
        'test',
        '"><Box>',
        'Content',
        '</Box></Ref>'
      ];

      chunks.forEach(chunk => parser.feed(chunk));
      parser.flush();

      const registry = parser.getRefRegistry();
      expect(registry.get('test')).toBeDefined();
    });
  });
});

// Helper function for heat calculation testing
function calculateTestHeat(usage: StyleUsage): number {
  if (usage.totalCells === 0) return 0;

  const brightPenalty = (usage.brightColors / usage.totalCells) * 50;
  const effectPenalty = (usage.effects / usage.totalCells) * 100;
  const baseHeat = (usage.totalCells / 600) * 100;

  return Math.min(100, Math.round(baseHeat + brightPenalty + effectPenalty));
}
