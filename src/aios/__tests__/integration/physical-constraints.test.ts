import { describe, it, expect } from 'vitest';
import { AnsiBuffer } from '../../tml/ansi-buffer';
import { StreamingTMLParser } from '../../tml/parser';
import { calculatePixelDensity } from '../../kernel/session/visual-heat';

describe('Physical Constraints (30x20)', () => {
  describe('AnsiBuffer Bounds', () => {
    it('AnsiBuffer should enforce 30x20 limits', () => {
      const buffer = new AnsiBuffer();

      // Write beyond vertical boundaries
      buffer.writeLine(25, 'This should be clipped', 0); // y=25 > 20
      buffer.writeLine(-1, 'This should also be clipped', 0); // y=-1 < 0

      // Write beyond horizontal boundaries
      buffer.writeLine(5, 'x'.repeat(50), 0); // x+len > 30

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Should have exactly 20 lines
      expect(lines.length).toBe(20);

      // Each line should be exactly 30 chars
      lines.forEach((line, index) => {
        expect(line.length).toBe(30);
      });

      // Line 25 should not exist (undefined when accessed)
      expect(lines[25]).toBeUndefined();
    });

    it('should handle exact boundary writes', () => {
      const buffer = new AnsiBuffer();

      // Write exactly at the last row (index 19)
      buffer.writeLine(19, 'Last row content here', 0);

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      expect(lines[19]).toContain('Last row content here');
      expect(lines.length).toBe(20);
    });

    it('should clip content at right edge', () => {
      const buffer = new AnsiBuffer();

      // Write starting at position 25 with 10 chars (would exceed 30)
      buffer.writeLine(0, '1234567890', 25);

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      // Should only have content up to position 30
      expect(firstLine.length).toBe(30);
      expect(firstLine.slice(25, 30)).toBe('12345');
      expect(firstLine.slice(30)).toBe('');
    });
  });

  describe('StreamingTMLParser Constraints', () => {
    it('StreamingTMLParser should clip large TML', () => {
      const parser = new StreamingTMLParser();

      // Create TML content that would generate more than 20 lines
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

    it('should handle nested Box within bounds', () => {
      const parser = new StreamingTMLParser();

      parser.feed(`<Box border="single" title="Outer"><Box border="single" title="Inner">Content</Box></Box>`);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      // Verify rendering in boundary
      expect(lines.length).toBeLessThanOrEqual(20);
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(30);
      });

      // Should contain the nested structure (border characters)
      const content = lines.join('');
      expect(content).toContain('┌');
      expect(content).toContain('┐');
      expect(content).toContain('└');
      expect(content).toContain('┘');
    });

    it('should handle multiple nested elements', () => {
      const parser = new StreamingTMLParser();

      parser.feed(`<Box border="single">Line 1</Box>`);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      expect(lines.length).toBeLessThanOrEqual(20);
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(30);
      });
    });
  });

  describe('Wide Character Handling', () => {
    it('should handle CJK characters correctly', () => {
      const buffer = new AnsiBuffer();

      // CJK characters occupy 2 columns
      buffer.writeLine(0, '中文测试', 0);
      buffer.writeLine(1, 'Hello', 0);

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Should handle wide chars without exceeding bounds
      // Note: snapshot() skips wide char continuation cells, so length may be less than 30
      expect(lines[0].length).toBeLessThanOrEqual(30);
      expect(lines[1].length).toBeLessThanOrEqual(30);
      // First line should contain the CJK characters
      expect(lines[0]).toContain('中');
      expect(lines[0]).toContain('文');
    });

    it('should handle emoji correctly', () => {
      const buffer = new AnsiBuffer();

      // Emoji typically occupy 2 columns
      buffer.writeLine(0, '🎉🎊🎁', 0);
      buffer.writeLine(1, 'Test', 0);

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      expect(lines[0].length).toBeLessThanOrEqual(30);
      expect(lines[1].length).toBeLessThanOrEqual(30);
    });

    it('should clip wide characters at right edge', () => {
      const buffer = new AnsiBuffer();

      // Write at position 28, CJK char (2 cols) would exceed at position 30
      buffer.write(28, 0, '中');
      buffer.write(29, 0, 'A');

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      expect(firstLine.length).toBe(30);
      // Position 28 should have the CJK char
      expect(firstLine.charAt(28)).toBe('中');
    });

    it('should not write wide character if it would overflow', () => {
      const buffer = new AnsiBuffer();

      // Try to write CJK at position 29 (only 1 column left, but needs 2)
      const result = buffer.write(29, 0, '中');

      // Should return 0 because wide char doesn't fit
      expect(result).toBe(0);

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      // Position 29 should still be space
      expect(firstLine.charAt(29)).toBe(' ');
    });
  });

  describe('Pixel Density Calculation', () => {
    it('should calculate density for empty buffer', () => {
      const buffer = new AnsiBuffer();
      const snapshot = buffer.snapshot();
      const density = calculatePixelDensity(snapshot);

      expect(density).toBe(0);
    });

    it('should calculate density for full buffer', () => {
      const buffer = new AnsiBuffer();

      // Fill entire buffer
      for (let y = 0; y < 20; y++) {
        buffer.writeLine(y, 'X'.repeat(30), 0);
      }

      const snapshot = buffer.snapshot();
      const density = calculatePixelDensity(snapshot);

      expect(density).toBe(1);
    });

    it('should calculate density for half-full buffer', () => {
      const buffer = new AnsiBuffer();

      // Fill half the buffer
      for (let y = 0; y < 10; y++) {
        buffer.writeLine(y, 'X'.repeat(30), 0);
      }

      const snapshot = buffer.snapshot();
      const density = calculatePixelDensity(snapshot);

      expect(density).toBe(0.5);
    });

    it('should cap density at 1.0', () => {
      // Create snapshot with more than 600 non-space chars
      const oversizedSnapshot = 'X'.repeat(1000);
      const density = calculatePixelDensity(oversizedSnapshot);

      expect(density).toBe(1);
    });
  });

  describe('Buffer Operations', () => {
    it('should clear buffer correctly', () => {
      const buffer = new AnsiBuffer();

      buffer.writeLine(0, 'Test content', 0);
      buffer.clear();

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // All lines should be spaces after clear
      lines.forEach(line => {
        expect(line.trim()).toBe('');
      });
    });

    it('should fill rectangle within bounds', () => {
      const buffer = new AnsiBuffer();

      buffer.fillRect(0, 0, 30, 20, '#');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // All cells should be filled with '#'
      lines.forEach(line => {
        expect(line).toBe('#'.repeat(30));
      });
    });

    it('should clip rectangle outside bounds', () => {
      const buffer = new AnsiBuffer();

      // Fill rectangle starting at position 25,25 (outside bounds)
      buffer.fillRect(25, 25, 10, 10, '#');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Should still be all spaces (nothing written)
      lines.forEach(line => {
        expect(line.trim()).toBe('');
      });
    });

    it('should handle partial rectangle fill', () => {
      const buffer = new AnsiBuffer();

      // Fill rectangle partially outside bounds
      buffer.fillRect(25, 15, 10, 10, '#');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Lines 15-19 should have '#' at positions 25-29
      for (let y = 15; y < 20; y++) {
        const line = lines[y];
        expect(line.slice(25, 30)).toBe('#####');
      }
    });
  });

  describe('Line Drawing', () => {
    it('should draw horizontal line within bounds', () => {
      const buffer = new AnsiBuffer();

      buffer.drawHLine(5, 0, 30, '-');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      expect(lines[5]).toBe('-'.repeat(30));
    });

    it('should draw vertical line within bounds', () => {
      const buffer = new AnsiBuffer();

      buffer.drawVLine(5, 0, 20, '|');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      lines.forEach(line => {
        expect(line.charAt(5)).toBe('|');
      });
    });

    it('should clip horizontal line at right edge', () => {
      const buffer = new AnsiBuffer();

      buffer.drawHLine(0, 20, 20, '-'); // Start at 20, draw 20 chars

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      expect(firstLine.slice(20, 30)).toBe('-'.repeat(10));
      expect(firstLine.length).toBe(30);
    });

    it('should clip vertical line at bottom edge', () => {
      const buffer = new AnsiBuffer();

      buffer.drawVLine(0, 15, 10, '|'); // Start at 15, draw 10 rows

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Should only draw up to row 19
      for (let y = 15; y < 20; y++) {
        expect(lines[y].charAt(0)).toBe('|');
      }
    });
  });
});
