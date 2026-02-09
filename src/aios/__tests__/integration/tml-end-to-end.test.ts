import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  TMLAgent,
  createTMLSession,
} from '../../kernel/agent-tml';
import { extractTMLFromResponse } from '../../tml/pipeline';
import { StreamingTMLParser } from '../../tml/parser';
import { calculatePixelDensity, calculateVisualHeat } from '../../protocol/constants';
import { injectSnapshot, createPerceptionBlock } from '../../kernel/snapshot-inject';
import { AnsiBuffer } from '../../tml/ansi-buffer';
import { isHighDensity } from '../../protocol/constants';

describe('TML End-to-End', () => {
  describe('Perception Loop', () => {
    it('should inject snapshot into context', async () => {
      // 1. Create a session with initial content
      const session = createTMLSession();
      expect(session).toBeDefined();
      expect(session.id).toBeDefined();
      expect((session as { lastSnapshot?: string }).lastSnapshot).toBeDefined();

      // 2. Create messages and inject snapshot
      const messages = [
        { role: 'system' as const, content: 'System prompt' },
        { role: 'user' as const, content: 'User message' },
      ];

      const snapshot = (session as { lastSnapshot?: string }).lastSnapshot || 'Initial screen';
      const result = injectSnapshot(messages, snapshot);

      // 3. Verify message history contains snapshot
      expect(result.length).toBe(3);
      expect(result[0].role).toBe('system');
      expect(result[0].content).toBe('System prompt');
      expect(result[1].role).toBe('system');
      expect(result[1].content).toContain('[SNAPSHOT]');
      expect(result[1].content).toContain(snapshot);
      expect(result[2].role).toBe('user');
    });

    it('should maintain 30x20 constraint across turns', async () => {
      const session = createTMLSession();
      const parser = new StreamingTMLParser();

      // Simulate multiple turns
      for (let turn = 1; turn <= 3; turn++) {
        const tmlContent = `<Box border="single">Turn ${turn}</Box>`;
        parser.feed(tmlContent);
        parser.flush();

        const snapshot = parser.getSnapshot();
        const lines = snapshot.split('\n');

        // Verify 30x20 constraint
        expect(lines.length).toBeLessThanOrEqual(20);
        lines.forEach(line => {
          expect(line.length).toBeLessThanOrEqual(30);
        });

        parser.reset();
      }
    });

    it('should create perception block with metadata', () => {
      const snapshot = 'Line 1\nLine 2';
      const turn = 5;
      const block = createPerceptionBlock(snapshot, turn);

      expect(block).toContain('[SNAPSHOT]');
      expect(block).toContain('[/SNAPSHOT]');
      expect(block).toContain(`turn=${turn}`);
      expect(block).toContain('Line 1');
      expect(block).toContain('ts=');
    });
  });

  describe('Visual Heat Metabolism', () => {
    it('should calculate higher heat for dense content', async () => {
      // Low density content (mostly empty) - ~25 chars, ~6 tokens
      const lowDensityTML = '<Box border="single">Hi</Box>';
      const lowTokenCount = Math.ceil(lowDensityTML.length / 4);
      const lowPixelDensity = 0.1; // Low density
      const lowHeat = calculateVisualHeat(lowTokenCount, lowPixelDensity);

      // High density content (filled) - ~225 chars, ~56 tokens
      const highDensityTML = '<Box border="single">' + 'A'.repeat(200) + '</Box>';
      const highTokenCount = Math.ceil(highDensityTML.length / 4);
      const highPixelDensity = 0.8; // High density
      const highHeat = calculateVisualHeat(highTokenCount, highPixelDensity);

      // High density should have higher heat
      expect(highHeat).toBeGreaterThan(lowHeat);
      expect(highPixelDensity).toBeGreaterThan(lowPixelDensity);
    });

    it('should apply penalty for density > 80%', async () => {
      // Create a buffer filled with non-space characters (>80% density)
      const buffer = new AnsiBuffer();
      // Fill entire buffer with X's (100% density)
      for (let y = 0; y < 20; y++) {
        buffer.writeLine(y, 'X'.repeat(30), 0);
      }
      const denseSnapshot = buffer.snapshot();
      const tokenCount = 10;

      // Calculate pixel density from the snapshot
      const nonSpaceChars = denseSnapshot.replace(/\s/g, '').length;
      const pixelDensity = calculatePixelDensity(nonSpaceChars);
      const heat = calculateVisualHeat(tokenCount, pixelDensity);

      // Should have heat due to density
      // With 100% density (600 non-space chars):
      // heat = 10 * 0.1 + 1.0 * 100 * 0.05 = 1 + 5 = 6
      expect(heat).toBeGreaterThan(5);
      expect(isHighDensity(pixelDensity)).toBe(true);
    });

    it('should calculate pixel density correctly', () => {
      // Empty: 0 non-space chars
      expect(calculatePixelDensity(0)).toBe(0);
      // Half full: 300 non-space chars out of 600 total
      expect(calculatePixelDensity(300)).toBe(0.5);
      // Full: 600 non-space chars
      expect(calculatePixelDensity(600)).toBe(1);
    });
  });

  describe('Streaming Flow', () => {
    it('should parse TML in real-time during streaming', async () => {
      const parser = new StreamingTMLParser();

      // Feed TML in chunks like real streaming
      const chunks = ['<Box border="single">', 'Test Content', '</Box>'];

      for (const chunk of chunks) {
        parser.feed(chunk);
        const frame = parser.getFrame();
        expect(frame).toBeDefined();
        expect(typeof frame).toBe('string');
      }

      parser.flush();
      const finalSnapshot = parser.getSnapshot();
      // The Box border should be rendered
      expect(finalSnapshot).toContain('┌');
      expect(finalSnapshot).toContain('┐');
      expect(finalSnapshot).toContain('└');
      expect(finalSnapshot).toContain('┘');
    });

    it('should handle incomplete tags during streaming', async () => {
      const parser = new StreamingTMLParser();

      // Feed incomplete TML
      parser.feed('<Box border="single">Hello');
      const midFrame = parser.getFrame();
      expect(midFrame).toBeDefined();

      // Complete the tag
      parser.feed(' World</Box>');
      parser.flush();

      const finalSnapshot = parser.getSnapshot();
      // The border should be rendered
      expect(finalSnapshot).toContain('┌');
      expect(finalSnapshot).toContain('┐');
    });

    it('should reset parser correctly', async () => {
      const parser = new StreamingTMLParser();

      parser.feed('<Box>Content</Box>');
      parser.flush();
      const firstSnapshot = parser.getSnapshot();

      parser.reset();
      const resetSnapshot = parser.getSnapshot();

      // After reset, should be empty (all spaces)
      expect(resetSnapshot.trim()).toBe('');

      // Can parse new content after reset
      parser.feed('<Box>New</Box>');
      parser.flush();
      const secondSnapshot = parser.getSnapshot();
      expect(secondSnapshot).toContain('New');
    });
  });

  describe('Physical Constraints', () => {
    it('should hard-clip content exceeding 30x20', async () => {
      const buffer = new AnsiBuffer();

      // Try to write beyond boundaries
      buffer.writeLine(25, 'This should be clipped', 0); // y=25 > 20
      buffer.writeLine(5, 'x'.repeat(50), 0); // x+len > 30

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Should be exactly 20 lines
      expect(lines.length).toBe(20);

      // Each line should be exactly 30 chars
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(30);
      });

      // Line 25 should not exist (0-indexed, so lines[25] is the 26th line)
      expect(lines[25]).toBeUndefined();
    });

    it('should handle wide characters correctly', async () => {
      const buffer = new AnsiBuffer();

      // CJK characters take 2 columns
      buffer.writeLine(0, '中文测试', 0);
      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      // Should handle wide chars without exceeding bounds
      expect(firstLine.length).toBeLessThanOrEqual(30);
    });

    it('should clip wide characters at right edge', () => {
      const buffer = new AnsiBuffer();

      // Write at position 29 (last column), wide char should be clipped
      const result = buffer.write(29, 0, '中'); // CJK char is 2 columns

      // Should return 0 because wide char doesn't fit
      expect(result).toBe(0);
    });

    it('should enforce 30x20 in StreamingTMLParser', () => {
      const parser = new StreamingTMLParser();

      // Create TML that would exceed bounds
      const longTML = '<Box>' + 'A'.repeat(1000) + '</Box>';
      parser.feed(longTML);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      // Should be constrained to 20 lines
      expect(lines.length).toBeLessThanOrEqual(20);

      // Each line should be constrained to 30 chars
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(30);
      });
    });
  });

  describe('TML Response Extraction', () => {
    it('should extract TML from Box tags', () => {
      const response = 'Some text <Box border="single">Content</Box> more text';
      const extracted = extractTMLFromResponse(response);

      expect(extracted).toBe('<Box border="single">Content</Box>');
    });

    it('should extract TML from JSON action format', () => {
      const response = '{"type": "RENDER_TML", "payload": {"tml": "<Box>Test</Box>"}}';
      const extracted = extractTMLFromResponse(response);

      expect(extracted).toBe('<Box>Test</Box>');
    });

    it('should wrap plain text in Box', () => {
      const response = 'Plain text response';
      const extracted = extractTMLFromResponse(response);

      expect(extracted).toContain('<Box');
      expect(extracted).toContain('Plain text response');
    });
  });

  describe('Session Management', () => {
    it('should create TML session with initial state', () => {
      const session = createTMLSession();

      expect(session.id).toBeDefined();
      expect((session as { lastSnapshot?: string }).lastSnapshot).toBeDefined();
      expect(session.turnCount).toBe(0);
      expect(session.history).toEqual([]);
    });

    it('should create TML session with context', () => {
      const context = { theme: 'dark', userId: '123' };
      const session = createTMLSession(context);

      expect(session.context).toMatchObject(context);
    });
  });
});
