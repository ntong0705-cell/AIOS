/**
 * ANSI Buffer Unit Tests
 * Tests for the 30x20 ANSI buffer implementation.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { AnsiBuffer, createBuffer, type AnsiStyle } from '../ansi-buffer';

describe('AnsiBuffer', () => {
  let buffer: AnsiBuffer;

  beforeEach(() => {
    buffer = new AnsiBuffer();
  });

  describe('dimensions', () => {
    it('should have width of 30', () => {
      expect(buffer.width).toBe(30);
    });

    it('should have height of 20', () => {
      expect(buffer.height).toBe(20);
    });
  });

  describe('basic writing', () => {
    it('should write a character at position', () => {
      buffer.write(0, 0, 'X');
      expect(buffer.getChar(0, 0)).toBe('X');
    });

    it('should write a line of text', () => {
      buffer.writeLine(0, 'Hello', 0);
      expect(buffer.getChar(0, 0)).toBe('H');
      expect(buffer.getChar(4, 0)).toBe('o');
    });

    it('should handle empty text', () => {
      buffer.writeLine(0, '', 0);
      expect(buffer.getChar(0, 0)).toBe(' ');
    });
  });

  describe('clipping - 30x20 hard limits', () => {
    it('should clip writes beyond width (x >= 30)', () => {
      buffer.write(30, 0, 'X');
      buffer.write(35, 0, 'Y');
      // Should not throw and should not affect buffer
      expect(buffer.getChar(0, 0)).toBe(' ');
    });

    it('should clip writes beyond height (y >= 20)', () => {
      buffer.write(0, 20, 'X');
      buffer.write(0, 25, 'Y');
      // Should not throw
      expect(buffer.getChar(0, 0)).toBe(' ');
    });

    it('should clip writes at negative coordinates', () => {
      buffer.write(-1, 0, 'X');
      buffer.write(0, -1, 'Y');
      // Should not throw
      expect(buffer.getChar(0, 0)).toBe(' ');
    });

    it('should clip line text at width boundary', () => {
      const longText = 'A'.repeat(35);
      buffer.writeLine(0, longText, 0);

      const snapshot = buffer.snapshot();
      const firstLine = snapshot.split('\n')[0];
      expect(firstLine.length).toBeLessThanOrEqual(30);
      expect(firstLine).toBe('A'.repeat(30));
    });

    it('should clip wrapped text at 20 rows', () => {
      const manyLines = Array(25).fill('Line').join('\n');
      buffer.writeWrapped(0, 0, 30, manyLines);

      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');
      expect(lines.length).toBe(20);
    });

    it('should clip wide characters at boundary', () => {
      // Wide character at position 29 would need 2 columns
      buffer.write(29, 0, '中');
      // Should be clipped since it would exceed 30 columns
      expect(buffer.getChar(29, 0)).toBe(' ');
    });

    it('should handle wide characters within bounds', () => {
      // Wide character at position 28 needs columns 28 and 29
      buffer.write(28, 0, '中');
      expect(buffer.getChar(28, 0)).toBe('中');
    });
  });

  describe('snapshot generation', () => {
    it('should generate 20 lines', () => {
      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');
      expect(lines.length).toBe(20);
    });

    it('should generate lines of 30 characters', () => {
      buffer.writeLine(0, 'Hello World', 0);
      const snapshot = buffer.snapshot();
      const lines = snapshot.split('\n');

      for (const line of lines) {
        expect(line.length).toBe(30);
      }
    });

    it('should not contain ANSI escape codes', () => {
      buffer.write(0, 0, 'X', { color: 'red', bold: true });
      const snapshot = buffer.snapshot();

      expect(snapshot).not.toContain('\u001b[');
      expect(snapshot).not.toContain('\u001b[0m');
    });

    it('should contain only the character content', () => {
      buffer.write(0, 0, 'H');
      buffer.write(1, 0, 'i');
      const snapshot = buffer.snapshot();

      expect(snapshot.startsWith('Hi')).toBe(true);
    });
  });

  describe('render with ANSI codes', () => {
    it('should include ANSI codes for styled text', () => {
      buffer.write(0, 0, 'X', { color: 'red' });
      const rendered = buffer.render();

      expect(rendered).toContain('\u001b[');
    });

    it('should reset styles at end of line', () => {
      buffer.write(0, 0, 'X', { color: 'red' });
      const rendered = buffer.render();
      const firstLine = rendered.split('\n')[0];

      expect(firstLine).toContain('\u001b[0m');
    });

    it('should handle multiple styles', () => {
      buffer.write(0, 0, 'A', { color: 'red' });
      buffer.write(1, 0, 'B', { color: 'blue', bold: true });
      const rendered = buffer.render();

      expect(rendered).toContain('\u001b[31m'); // Red
      expect(rendered).toContain('\u001b[34m'); // Blue
      expect(rendered).toContain('\u001b[1m');  // Bold
    });
  });

  describe('clear', () => {
    it('should clear all content', () => {
      buffer.writeLine(0, 'Hello World', 0);
      buffer.clear();

      const snapshot = buffer.snapshot();
      expect(snapshot.trim()).toBe('');
    });

    it('should fill with spaces', () => {
      buffer.write(0, 0, 'X');
      buffer.clear();

      expect(buffer.getChar(0, 0)).toBe(' ');
    });
  });

  describe('fillRect', () => {
    it('should fill a rectangular region', () => {
      buffer.fillRect(1, 1, 3, 3, '#');

      expect(buffer.getChar(1, 1)).toBe('#');
      expect(buffer.getChar(3, 3)).toBe('#');
      expect(buffer.getChar(0, 0)).toBe(' '); // Outside rect
    });

    it('should clip rectangle to buffer bounds', () => {
      buffer.fillRect(28, 18, 5, 5, '#');

      expect(buffer.getChar(28, 18)).toBe('#');
      expect(buffer.getChar(29, 19)).toBe('#');
      // Should not throw for out of bounds
    });
  });

  describe('draw lines', () => {
    it('should draw horizontal line', () => {
      buffer.drawHLine(5, 0, 10, '-');

      for (let x = 0; x < 10; x++) {
        expect(buffer.getChar(x, 5)).toBe('-');
      }
      expect(buffer.getChar(10, 5)).toBe(' ');
    });

    it('should draw vertical line', () => {
      buffer.drawVLine(5, 0, 10, '|');

      for (let y = 0; y < 10; y++) {
        expect(buffer.getChar(5, y)).toBe('|');
      }
      expect(buffer.getChar(5, 10)).toBe(' ');
    });

    it('should clip lines to buffer bounds', () => {
      buffer.drawHLine(19, 25, 10, '-');
      buffer.drawVLine(25, 15, 10, '|');

      // Should not throw and should clip correctly
      expect(buffer.getChar(29, 19)).toBe('-');
      expect(buffer.getChar(25, 19)).toBe('|');
    });
  });

  describe('getRegion', () => {
    it('should return a rectangular region', () => {
      buffer.writeLine(0, 'ABCDEFGHIJ', 0);
      buffer.writeLine(1, 'KLMNOPQRST', 0);

      const region = buffer.getRegion(2, 0, 4, 2);

      expect(region).toHaveLength(2);
      expect(region[0]).toEqual(['C', 'D', 'E', 'F']);
      expect(region[1]).toEqual(['M', 'N', 'O', 'P']);
    });

    it('should clip region to buffer bounds', () => {
      buffer.writeLine(19, 'ABCDEFGHIJ', 25);

      const region = buffer.getRegion(28, 18, 5, 5);

      expect(region.length).toBeLessThanOrEqual(2); // Only rows 18, 19 exist
      if (region.length > 0) {
        expect(region[0].length).toBeLessThanOrEqual(2); // Only cols 28, 29 exist
      }
    });
  });

  describe('style handling', () => {
    it('should store and retrieve style', () => {
      const style: AnsiStyle = { color: 'red', bold: true };
      buffer.write(0, 0, 'X', style);

      const retrievedStyle = buffer.getStyle(0, 0);
      expect(retrievedStyle.color).toBe('red');
      expect(retrievedStyle.bold).toBe(true);
    });

    it('should handle default style for empty cells', () => {
      const style = buffer.getStyle(0, 0);
      expect(style).toEqual({});
    });
  });

  describe('createBuffer factory', () => {
    it('should create a new AnsiBuffer', () => {
      const buf = createBuffer();
      expect(buf).toBeInstanceOf(AnsiBuffer);
      expect(buf.width).toBe(30);
      expect(buf.height).toBe(20);
    });
  });

  describe('edge cases', () => {
    it('should handle writing at exact boundaries', () => {
      buffer.write(29, 19, 'X');
      expect(buffer.getChar(29, 19)).toBe('X');
    });

    it('should handle zero-width writes', () => {
      buffer.writeLine(0, '', 0);
      // Should not affect buffer
      expect(buffer.getChar(0, 0)).toBe(' ');
    });

    it('should handle special characters', () => {
      buffer.write(0, 0, '┌');
      buffer.write(1, 0, '─');
      buffer.write(2, 0, '┐');

      expect(buffer.getChar(0, 0)).toBe('┌');
      expect(buffer.getChar(1, 0)).toBe('─');
      expect(buffer.getChar(2, 0)).toBe('┐');
    });

    it('should handle emoji (wide characters)', () => {
      buffer.write(0, 0, '😀');
      // Emoji is 2 columns wide
      expect(buffer.getChar(0, 0)).toBe('😀');
    });
  });
});
