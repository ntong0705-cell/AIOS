/**
 * Style Renderers Tests
 * Tests for Color and Effect tag renderers.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { AnsiBuffer, AnsiStyle } from '../ansi-buffer';
import { ColorRenderer, EffectRenderer, registerStyleRenderers } from '../style-renderers';
import { TMLNode, RenderContext, registerTagRenderer, getTagRenderer } from '../tags';
import { NAMED_COLORS, parseColor, parseBgColor, hexTo256, indexToAnsiFg, indexToAnsiBg, isBrightColor } from '../color-utils';

describe('ColorRenderer', () => {
  let buffer: AnsiBuffer;
  let renderer: ColorRenderer;
  let baseContext: RenderContext;

  beforeEach(() => {
    buffer = new AnsiBuffer();
    renderer = new ColorRenderer();
    baseContext = {
      x: 0,
      y: 0,
      width: 30,
      height: 20,
    };
  });

  describe('Named Colors', () => {
    it('should render text with foreground color', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { fg: 'red' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.color).toBe('\u001b[31m');
    });

    it('should render text with background color', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { bg: 'blue' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.bgColor).toBe('\u001b[44m');
    });

    it('should render text with both foreground and background colors', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { fg: 'white', bg: 'blue' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.color).toBe('\u001b[37m');
      expect(style.bgColor).toBe('\u001b[44m');
    });

    it('should support all named colors', () => {
      const colorNames = Object.keys(NAMED_COLORS);

      for (const colorName of colorNames) {
        const testBuffer = new AnsiBuffer();
        const children: TMLNode[] = [
          { type: 'text', content: 'Test' }
        ];

        renderer.render(testBuffer, { fg: colorName }, children, baseContext);

        const style = testBuffer.getStyle(0, 0);
        expect(style.color).toBe(NAMED_COLORS[colorName]);
      }
    });

    it('should support gray and grey as aliases', () => {
      const childrenGray: TMLNode[] = [{ type: 'text', content: 'Test' }];
      const bufferGray = new AnsiBuffer();
      renderer.render(bufferGray, { fg: 'gray' }, childrenGray, baseContext);

      const childrenGrey: TMLNode[] = [{ type: 'text', content: 'Test' }];
      const bufferGrey = new AnsiBuffer();
      renderer.render(bufferGrey, { fg: 'grey' }, childrenGrey, baseContext);

      expect(bufferGray.getStyle(0, 0).color).toBe(bufferGrey.getStyle(0, 0).color);
    });
  });

  describe('Hex Colors', () => {
    it('should convert hex color to 256-color ANSI code', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { fg: '#FF0000' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.color).toMatch(/^\u001b\[38;5;\d+m$/);
    });

    it('should convert hex background color to 256-color ANSI code', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { bg: '#0000FF' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.bgColor).toMatch(/^\u001b\[48;5;\d+m$/);
    });

    it('should handle shorthand hex colors (#RGB)', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { fg: '#F00' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.color).toMatch(/^\u001b\[38;5;\d+m$/);
    });
  });

  describe('256 Color Index', () => {
    it('should support direct 256-color index for foreground', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { fg: '196' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.color).toBe('\u001b[38;5;196m');
    });

    it('should support direct 256-color index for background', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { bg: '21' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.bgColor).toBe('\u001b[48;5;21m');
    });

    it('should support color index 0 (black)', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { fg: '0' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.color).toBe('\u001b[38;5;0m');
    });

    it('should support color index 255 (white)', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { fg: '255' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.color).toBe('\u001b[38;5;255m');
    });
  });

  describe('Style Inheritance', () => {
    it('should inherit parent style', () => {
      const parentStyle: AnsiStyle = {
        bold: true,
        color: '\u001b[31m'
      };

      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, { fg: 'blue' }, children, {
        ...baseContext,
        style: parentStyle
      });

      const style = buffer.getStyle(0, 0);
      expect(style.bold).toBe(true);
      expect(style.color).toBe('\u001b[34m'); // blue overrides red
    });

    it('should preserve parent style when not overridden', () => {
      const parentStyle: AnsiStyle = {
        bold: true,
        underline: true
      };

      const children: TMLNode[] = [
        { type: 'text', content: 'Hello' }
      ];

      renderer.render(buffer, {}, children, {
        ...baseContext,
        style: parentStyle
      });

      const style = buffer.getStyle(0, 0);
      expect(style.bold).toBe(true);
      expect(style.underline).toBe(true);
    });
  });

  describe('Nested Content', () => {
    it('should render nested text nodes', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Line1\nLine2' }
      ];

      renderer.render(buffer, { fg: 'green' }, children, baseContext);

      expect(buffer.getStyle(0, 0).color).toBe('\u001b[32m');
      expect(buffer.getStyle(0, 1).color).toBe('\u001b[32m');
    });
  });
});

describe('EffectRenderer', () => {
  let buffer: AnsiBuffer;
  let renderer: EffectRenderer;
  let baseContext: RenderContext;

  beforeEach(() => {
    buffer = new AnsiBuffer();
    renderer = new EffectRenderer();
    baseContext = {
      x: 0,
      y: 0,
      width: 30,
      height: 20,
    };
  });

  describe('Effect Types', () => {
    it('should apply bold effect', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Bold Text' }
      ];

      renderer.render(buffer, { type: 'bold' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.bold).toBe(true);
    });

    it('should apply dim effect', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Dim Text' }
      ];

      renderer.render(buffer, { type: 'dim' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.dim).toBe(true);
    });

    it('should apply underline effect', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Underlined' }
      ];

      renderer.render(buffer, { type: 'underline' }, children, baseContext);

      const style = buffer.getStyle(0, 0);
      expect(style.underline).toBe(true);
    });

    it('should apply blink effect', () => {
      const children: TMLNode[] = [
        { type: 'text', content: 'Blinking' }
      ];

      renderer.render(buffer, { type: 'blink' }, children, baseContext);

      const style = buffer.getStyle(0, 0) as AnsiStyle & { blink?: boolean };
      expect(style.blink).toBe(true);
    });
  });

  describe('Style Inheritance', () => {
    it('should inherit parent style while adding effect', () => {
      const parentStyle: AnsiStyle = {
        color: '\u001b[31m',
        bold: true
      };

      const children: TMLNode[] = [
        { type: 'text', content: 'Text' }
      ];

      renderer.render(buffer, { type: 'underline' }, children, {
        ...baseContext,
        style: parentStyle
      });

      const style = buffer.getStyle(0, 0);
      expect(style.color).toBe('\u001b[31m');
      expect(style.bold).toBe(true);
      expect(style.underline).toBe(true);
    });

    it('should override parent effect of same type', () => {
      const parentStyle: AnsiStyle = {
        bold: false
      };

      const children: TMLNode[] = [
        { type: 'text', content: 'Text' }
      ];

      renderer.render(buffer, { type: 'bold' }, children, {
        ...baseContext,
        style: parentStyle
      });

      const style = buffer.getStyle(0, 0);
      expect(style.bold).toBe(true);
    });
  });
});

describe('Color Utils', () => {
  describe('parseColor', () => {
    it('should parse named colors', () => {
      expect(parseColor('red')).toBe('\u001b[31m');
      expect(parseColor('green')).toBe('\u001b[32m');
      expect(parseColor('blue')).toBe('\u001b[34m');
    });

    it('should parse hex colors to 256-color codes', () => {
      const result = parseColor('#FF0000');
      expect(result).toMatch(/^\u001b\[38;5;\d+m$/);
    });

    it('should parse 256-color indices', () => {
      expect(parseColor('196')).toBe('\u001b[38;5;196m');
      expect(parseColor('0')).toBe('\u001b[38;5;0m');
      expect(parseColor('255')).toBe('\u001b[38;5;255m');
    });

    it('should return empty string for invalid colors', () => {
      expect(parseColor('invalid')).toBe('');
      expect(parseColor('')).toBe('');
    });
  });

  describe('parseBgColor', () => {
    it('should parse named background colors', () => {
      expect(parseBgColor('red')).toBe('\u001b[41m');
      expect(parseBgColor('blue')).toBe('\u001b[44m');
    });

    it('should parse hex colors to 256-color background codes', () => {
      const result = parseBgColor('#0000FF');
      expect(result).toMatch(/^\u001b\[48;5;\d+m$/);
    });

    it('should parse 256-color indices for background', () => {
      expect(parseBgColor('21')).toBe('\u001b[48;5;21m');
    });
  });

  describe('hexTo256', () => {
    it('should convert pure red', () => {
      const index = hexTo256('#FF0000');
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThanOrEqual(255);
    });

    it('should convert pure green', () => {
      const index = hexTo256('#00FF00');
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThanOrEqual(255);
    });

    it('should convert pure blue', () => {
      const index = hexTo256('#0000FF');
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThanOrEqual(255);
    });

    it('should convert white', () => {
      const index = hexTo256('#FFFFFF');
      expect(index).toBeGreaterThanOrEqual(231); // Should be in grayscale or bright
    });

    it('should convert black', () => {
      const index = hexTo256('#000000');
      // Black maps to grayscale range (232-255), specifically 232 (darkest)
      expect(index).toBeGreaterThanOrEqual(232);
      expect(index).toBeLessThanOrEqual(255);
    });

    it('should handle shorthand hex', () => {
      const full = hexTo256('#FF0000');
      const short = hexTo256('#F00');
      expect(full).toBe(short);
    });
  });

  describe('indexToAnsiFg', () => {
    it('should convert index to foreground code', () => {
      expect(indexToAnsiFg(196)).toBe('\u001b[38;5;196m');
      expect(indexToAnsiFg(0)).toBe('\u001b[38;5;0m');
      expect(indexToAnsiFg(255)).toBe('\u001b[38;5;255m');
    });

    it('should return empty string for out of range indices', () => {
      expect(indexToAnsiFg(-1)).toBe('');
      expect(indexToAnsiFg(256)).toBe('');
    });
  });

  describe('indexToAnsiBg', () => {
    it('should convert index to background code', () => {
      expect(indexToAnsiBg(21)).toBe('\u001b[48;5;21m');
      expect(indexToAnsiBg(0)).toBe('\u001b[48;5;0m');
      expect(indexToAnsiBg(255)).toBe('\u001b[48;5;255m');
    });

    it('should return empty string for out of range indices', () => {
      expect(indexToAnsiBg(-1)).toBe('');
      expect(indexToAnsiBg(256)).toBe('');
    });
  });

  describe('isBrightColor', () => {
    it('should identify bright named colors', () => {
      expect(isBrightColor('brightRed')).toBe(true);
      expect(isBrightColor('brightGreen')).toBe(true);
      expect(isBrightColor('brightYellow')).toBe(true);
      expect(isBrightColor('brightWhite')).toBe(true);
    });

    it('should identify non-bright named colors', () => {
      expect(isBrightColor('black')).toBe(false);
      expect(isBrightColor('red')).toBe(false);
      expect(isBrightColor('blue')).toBe(false);
      expect(isBrightColor('gray')).toBe(false);
    });

    it('should identify bright 256-color indices', () => {
      // Bright white in grayscale range
      expect(isBrightColor('255')).toBe(true);
      // Light gray
      expect(isBrightColor('250')).toBe(true);
    });

    it('should identify dark 256-color indices', () => {
      // Black
      expect(isBrightColor('0')).toBe(false);
      // Dark gray
      expect(isBrightColor('232')).toBe(false);
      expect(isBrightColor('240')).toBe(false);
    });

    it('should identify bright hex colors', () => {
      expect(isBrightColor('#FFFFFF')).toBe(true);
      expect(isBrightColor('#FFFF00')).toBe(true);
    });

    it('should identify dark hex colors', () => {
      expect(isBrightColor('#000000')).toBe(false);
      expect(isBrightColor('#333333')).toBe(false);
    });
  });
});

describe('Integration with AnsiBuffer', () => {
  it('should render ANSI output with colors', () => {
    const buffer = new AnsiBuffer();
    const colorRenderer = new ColorRenderer();

    const children: TMLNode[] = [
      { type: 'text', content: 'Red' }
    ];

    colorRenderer.render(buffer, { fg: 'red' }, children, {
      x: 0,
      y: 0,
      width: 30,
      height: 20
    });

    const output = buffer.render();
    expect(output).toContain('\u001b[31m');
    expect(output).toContain('Red');
  });

  it('should render ANSI output with 256-color', () => {
    const buffer = new AnsiBuffer();
    const colorRenderer = new ColorRenderer();

    const children: TMLNode[] = [
      { type: 'text', content: 'Color' }
    ];

    colorRenderer.render(buffer, { fg: '196' }, children, {
      x: 0,
      y: 0,
      width: 30,
      height: 20
    });

    const output = buffer.render();
    expect(output).toContain('\u001b[38;5;196m');
  });

  it('should render ANSI output with effects', () => {
    const buffer = new AnsiBuffer();
    const effectRenderer = new EffectRenderer();

    const children: TMLNode[] = [
      { type: 'text', content: 'Bold' }
    ];

    effectRenderer.render(buffer, { type: 'bold' }, children, {
      x: 0,
      y: 0,
      width: 30,
      height: 20
    });

    const output = buffer.render();
    expect(output).toContain('\u001b[1m');
    expect(output).toContain('Bold');
  });

  it('should render ANSI output with blink effect', () => {
    const buffer = new AnsiBuffer();
    const effectRenderer = new EffectRenderer();

    const children: TMLNode[] = [
      { type: 'text', content: 'Blink' }
    ];

    effectRenderer.render(buffer, { type: 'blink' }, children, {
      x: 0,
      y: 0,
      width: 30,
      height: 20
    });

    const output = buffer.render();
    expect(output).toContain('\u001b[5m');
    expect(output).toContain('Blink');
  });
});

describe('registerStyleRenderers', () => {
  it('should register Color and Effect renderers', () => {
    registerStyleRenderers();

    const colorRenderer = getTagRenderer('Color');
    const effectRenderer = getTagRenderer('Effect');

    expect(colorRenderer).toBeInstanceOf(ColorRenderer);
    expect(effectRenderer).toBeInstanceOf(EffectRenderer);
  });
});
