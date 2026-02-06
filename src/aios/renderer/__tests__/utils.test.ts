/**
 * AIOS Renderer Utils Tests
 * Tests for CJK handling, border rendering, and text utilities.
 */

import {
  getStringWidth,
  cropString,
  wrapText,
  truncateText,
  padToWidth,
  cropToDimensions,
  getBorderChars,
  createHorizontalBorder,
  createTitleBar,
  BORDER_CHARS,
} from '../utils';

describe('getStringWidth', () => {
  it('should return correct width for ASCII characters', () => {
    expect(getStringWidth('hello')).toBe(5);
    expect(getStringWidth('')).toBe(0);
    expect(getStringWidth(' ')).toBe(1);
  });

  it('should return 2 for CJK characters', () => {
    expect(getStringWidth('中')).toBe(2);
    expect(getStringWidth('文')).toBe(2);
    expect(getStringWidth('日')).toBe(2);
    expect(getStringWidth('本')).toBe(2);
    expect(getStringWidth('あ')).toBe(2);
    expect(getStringWidth('한')).toBe(2);
  });

  it('should handle mixed ASCII and CJK', () => {
    expect(getStringWidth('Hello世界')).toBe(9); // 5 + 2*2
    expect(getStringWidth('AI中文')).toBe(6); // 2 + 2*2
  });

  it('should handle emoji', () => {
    expect(getStringWidth('🎉')).toBe(2);
    expect(getStringWidth('Hello 🎉 World')).toBe(14);
  });
});

describe('cropString', () => {
  it('should return original string if within width', () => {
    expect(cropString('hello', 10)).toBe('hello');
    expect(cropString('hello', 5)).toBe('hello');
  });

  it('should crop ASCII string to width', () => {
    expect(cropString('hello world', 5)).toBe('hello');
    expect(cropString('hello world', 8)).toBe('hello wo');
  });

  it('should crop CJK string correctly', () => {
    expect(cropString('中文测试', 4)).toBe('中文'); // 2 CJK chars = 4 width
    expect(cropString('中文测试', 5)).toBe('中文'); // 5 width can only fit 2 CJK
    expect(cropString('中文测试', 6)).toBe('中文测'); // 3 CJK chars = 6 width
  });

  it('should handle mixed ASCII and CJK', () => {
    expect(cropString('Hello世界', 7)).toBe('Hello世'); // 5 + 2
    expect(cropString('AI中文', 4)).toBe('AI中'); // 2 + 2
  });
});

describe('wrapText', () => {
  it('should return single line if text fits', () => {
    expect(wrapText('hello', 10)).toEqual(['hello']);
    expect(wrapText('hello world', 20)).toEqual(['hello world']);
  });

  it('should wrap text at word boundaries', () => {
    expect(wrapText('hello world test', 10)).toEqual(['hello ', 'world test']);
    expect(wrapText('one two three', 5)).toEqual(['one ', 'two ', 'three']);
  });

  it('should wrap CJK text correctly', () => {
    const result = wrapText('这是一个很长的中文文本', 6);
    expect(result.length).toBeGreaterThan(1);
    // Each line should not exceed 6 width
    result.forEach(line => {
      expect(getStringWidth(line)).toBeLessThanOrEqual(6);
    });
  });

  it('should handle empty string', () => {
    expect(wrapText('', 10)).toEqual(['']);
  });

  it('should preserve existing newlines', () => {
    expect(wrapText('line1\nline2', 20)).toEqual(['line1', 'line2']);
    expect(wrapText('line1\n\nline3', 20)).toEqual(['line1', '', 'line3']);
  });

  it('should break long words that exceed max width', () => {
    expect(wrapText('supercalifragilistic', 10)).toEqual([
      'supercalif',
      'ragilistic',
    ]);
  });
});

describe('truncateText', () => {
  it('should return original if within width', () => {
    expect(truncateText('hello', 10)).toBe('hello');
    expect(truncateText('hello', 5)).toBe('hello');
  });

  it('should truncate with ellipsis', () => {
    expect(truncateText('hello world', 8)).toBe('hello w…');
    expect(truncateText('hello world', 5)).toBe('hell…');
  });

  it('should handle CJK truncation', () => {
    expect(truncateText('中文测试文本', 7)).toBe('中文测…'); // 6 + 1 for ellipsis
    expect(truncateText('中文测试', 5)).toBe('中文…'); // 4 + 1 for ellipsis
  });

  it('should use custom ellipsis', () => {
    expect(truncateText('hello world', 8, '...')).toBe('hello...');
  });
});

describe('padToWidth', () => {
  it('should pad left by default', () => {
    expect(padToWidth('hi', 5)).toBe('hi   ');
    expect(padToWidth('test', 6)).toBe('test  ');
  });

  it('should pad right when specified', () => {
    expect(padToWidth('hi', 5, 'right')).toBe('   hi');
    expect(padToWidth('test', 6, 'right')).toBe('  test');
  });

  it('should center when specified', () => {
    expect(padToWidth('hi', 5, 'center')).toBe(' hi  ');
    expect(padToWidth('test', 7, 'center')).toBe(' test  ');
  });

  it('should handle CJK characters correctly', () => {
    expect(padToWidth('中文', 6)).toBe('中文  '); // 4 + 2 spaces
    expect(padToWidth('中文', 6, 'center')).toBe(' 中文 '); // 1 left + 4 + 1 right
  });

  it('should return original if already at width', () => {
    expect(padToWidth('hello', 5)).toBe('hello');
  });

  it('should return original if exceeds width', () => {
    expect(padToWidth('hello world', 5)).toBe('hello world');
  });
});

describe('cropToDimensions', () => {
  it('should crop to specified width and height', () => {
    const input = 'line1\nline2\nline3\nline4';
    const result = cropToDimensions(input, 5, 3);
    expect(result).toBe('line1\nline2\nline3');
  });

  it('should pad lines shorter than width', () => {
    const input = 'hi\nhello';
    const result = cropToDimensions(input, 10, 2);
    expect(result).toBe('hi        \nhello     ');
  });

  it('should crop lines longer than width', () => {
    const input = 'superlongline\nshort';
    const result = cropToDimensions(input, 5, 2);
    expect(result).toBe('super\nshort');
  });

  it('should fill with spaces if not enough lines', () => {
    const input = 'line1';
    const result = cropToDimensions(input, 5, 3);
    expect(result).toBe('line1\n     \n     ');
  });

  it('should handle CJK correctly', () => {
    const input = '中文\n测试';
    const result = cropToDimensions(input, 6, 2);
    expect(result).toBe('中文  \n测试  ');
  });
});

describe('getBorderChars', () => {
  it('should return correct chars for single style', () => {
    const chars = getBorderChars('single');
    expect(chars.topLeft).toBe('┌');
    expect(chars.topRight).toBe('┐');
    expect(chars.horizontal).toBe('─');
    expect(chars.vertical).toBe('│');
  });

  it('should return correct chars for double style', () => {
    const chars = getBorderChars('double');
    expect(chars.topLeft).toBe('╔');
    expect(chars.horizontal).toBe('═');
    expect(chars.vertical).toBe('║');
  });

  it('should return correct chars for round style', () => {
    const chars = getBorderChars('round');
    expect(chars.topLeft).toBe('╭');
    expect(chars.topRight).toBe('╮');
  });

  it('should return correct chars for classic style', () => {
    const chars = getBorderChars('classic');
    expect(chars.topLeft).toBe('+');
    expect(chars.horizontal).toBe('-');
    expect(chars.vertical).toBe('|');
  });

  it('should default to single', () => {
    const chars = getBorderChars();
    expect(chars.topLeft).toBe('┌');
  });
});

describe('createHorizontalBorder', () => {
  it('should create top border', () => {
    expect(createHorizontalBorder(5, 'single', true)).toBe('┌───┐');
    expect(createHorizontalBorder(3, 'double', true)).toBe('╔═╗');
  });

  it('should create bottom border', () => {
    expect(createHorizontalBorder(5, 'single', false)).toBe('└───┘');
    expect(createHorizontalBorder(3, 'double', false)).toBe('╚═╝');
  });

  it('should handle minimum width', () => {
    expect(createHorizontalBorder(2, 'single', true)).toBe('┌┐');
    expect(createHorizontalBorder(1, 'single', true)).toBe('┌┐');
  });
});

describe('createTitleBar', () => {
  it('should create title bar with centered text', () => {
    const result = createTitleBar(10, 'single', 'Title');
    expect(result).toContain('Title');
    expect(result.startsWith('┌')).toBe(true);
    expect(result.endsWith('┐')).toBe(true);
  });

  it('should truncate long titles', () => {
    const result = createTitleBar(10, 'single', 'Very Long Title');
    expect(getStringWidth(result)).toBe(10);
  });

  it('should work with different border styles', () => {
    expect(createTitleBar(8, 'double', 'Test')).toContain('╔');
    expect(createTitleBar(8, 'round', 'Test')).toContain('╭');
  });
});
