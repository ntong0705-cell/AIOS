import { AnsiBuffer } from '@/services/tml/ansi-buffer';
import { StreamingTMLParser } from '@/services/tml/parser';
import { calculatePixelDensity } from '@/services/session/visual-heat';

describe('Physical Constraints (80x40)', () => {
  describe('AnsiBuffer Bounds', () => {
    it('AnsiBuffer should enforce 80x40 limits', () => {
      const buffer = new AnsiBuffer();

      // Write beyond vertical boundaries
      buffer.writeLine(45, 'This should be clipped', 0); // y=45 > 40
      buffer.writeLine(-1, 'This should also be clipped', 0); // y=-1 < 0

      // Write beyond horizontal boundaries
      buffer.writeLine(5, 'x'.repeat(100), 0); // x+len > 80

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Should have exactly 40 lines
      expect(lines.length).toBe(40);

      // Each line should be exactly 80 chars
      lines.forEach((line, index) => {
        expect(line.length).toBe(80);
      });

      // Line 45 should not exist (undefined when accessed)
      expect(lines[45]).toBeUndefined();
    });

    it('should handle exact boundary writes', () => {
      const buffer = new AnsiBuffer();

      // Write exactly at the last row (index 39)
      buffer.writeLine(39, 'Last row content here', 0);

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      expect(lines[39]).toContain('Last row content here');
      expect(lines.length).toBe(40);
    });

    it('should clip content at right edge', () => {
      const buffer = new AnsiBuffer();

      // Write starting at position 75 with 10 chars (would exceed 80)
      buffer.writeLine(0, '1234567890', 75);

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      // Should only have content up to position 80
      expect(firstLine.length).toBe(80);
      expect(firstLine.slice(75, 80)).toBe('12345');
      expect(firstLine.slice(80)).toBe('');
    });
  });

  describe('StreamingTMLParser Constraints', () => {
    it('StreamingTMLParser should clip large TML', () => {
      const parser = new StreamingTMLParser();

      // Create TML content that would generate more than 40 lines
      const longTML = '<Box>' + 'A'.repeat(4000) + '</Box>';
      parser.feed(longTML);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      // Should be constrained to 40 lines
      expect(lines.length).toBeLessThanOrEqual(40);

      // Each line should be constrained to 80 chars
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(80);
      });
    });

    it('should handle nested Box within bounds', () => {
      const parser = new StreamingTMLParser();

      parser.feed(`<Box border="single" title="Outer"><Box border="single" title="Inner">Content</Box></Box>`);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      // Verify rendering in boundary
      expect(lines.length).toBeLessThanOrEqual(40);
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(80);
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

      expect(lines.length).toBeLessThanOrEqual(40);
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(80);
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
      // Note: snapshot() skips wide char continuation cells, so length may be less than 80
      expect(lines[0].length).toBeLessThanOrEqual(80);
      expect(lines[1].length).toBeLessThanOrEqual(80);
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

      expect(lines[0].length).toBeLessThanOrEqual(80);
      expect(lines[1].length).toBeLessThanOrEqual(80);
    });

    it('should clip wide characters at right edge', () => {
      const buffer = new AnsiBuffer();

      // Write at position 78, CJK char (2 cols) would exceed at position 80
      buffer.write(78, 0, '中');
      buffer.write(79, 0, 'A');

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      expect(firstLine.length).toBe(80);
      // Position 78 should have the CJK char
      expect(firstLine.charAt(78)).toBe('中');
    });

    it('should not write wide character if it would overflow', () => {
      const buffer = new AnsiBuffer();

      // Try to write CJK at position 79 (only 1 column left, but needs 2)
      const result = buffer.write(79, 0, '中');

      // Should return 0 because wide char doesn't fit
      expect(result).toBe(0);

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      // Position 79 should still be space
      expect(firstLine.charAt(79)).toBe(' ');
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
      for (let y = 0; y < 40; y++) {
        buffer.writeLine(y, 'X'.repeat(80), 0);
      }

      const snapshot = buffer.snapshot();
      const density = calculatePixelDensity(snapshot);

      expect(density).toBe(1);
    });

    it('should calculate density for half-full buffer', () => {
      const buffer = new AnsiBuffer();

      // Fill half the buffer
      for (let y = 0; y < 20; y++) {
        buffer.writeLine(y, 'X'.repeat(80), 0);
      }

      const snapshot = buffer.snapshot();
      const density = calculatePixelDensity(snapshot);

      expect(density).toBe(0.5);
    });

    it('should cap density at 1.0', () => {
      // Create snapshot with more than 3200 non-space chars
      const oversizedSnapshot = 'X'.repeat(4000);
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

      buffer.fillRect(0, 0, 80, 40, '#');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // All cells should be filled with '#'
      lines.forEach(line => {
        expect(line).toBe('#'.repeat(80));
      });
    });

    it('should clip rectangle outside bounds', () => {
      const buffer = new AnsiBuffer();

      // Fill rectangle starting at position 85,45 (outside bounds)
      buffer.fillRect(85, 45, 10, 10, '#');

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
      buffer.fillRect(75, 35, 10, 10, '#');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Lines 35-39 should have '#' at positions 75-79
      for (let y = 35; y < 40; y++) {
        const line = lines[y];
        expect(line.slice(75, 80)).toBe('#####');
      }
    });
  });

  describe('Line Drawing', () => {
    it('should draw horizontal line within bounds', () => {
      const buffer = new AnsiBuffer();

      buffer.drawHLine(5, 0, 80, '-');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      expect(lines[5]).toBe('-'.repeat(80));
    });

    it('should draw vertical line within bounds', () => {
      const buffer = new AnsiBuffer();

      buffer.drawVLine(5, 0, 40, '|');

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      lines.forEach(line => {
        expect(line.charAt(5)).toBe('|');
      });
    });

    it('should clip horizontal line at right edge', () => {
      const buffer = new AnsiBuffer();

      buffer.drawHLine(0, 70, 20, '-'); // Start at 70, draw 20 chars

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];

      expect(firstLine.slice(70, 80)).toBe('-'.repeat(10));
      expect(firstLine.length).toBe(80);
    });

    it('should clip vertical line at bottom edge', () => {
      const buffer = new AnsiBuffer();

      buffer.drawVLine(0, 35, 10, '|'); // Start at 35, draw 10 rows

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      // Should only draw up to row 39
      for (let y = 35; y < 40; y++) {
        expect(lines[y].charAt(0)).toBe('|');
      }
    });
  });
});
