/**
 * TML ANSI Buffer
 * A 30x20 physical terminal buffer for rendering TML content.
 */

import { ANSI_ESCAPE_CODES, ANSI_RESET, TERMINAL } from '@/schemas/constants';
import { getStringWidth, cropString } from '@/lib/char-utils';
import { getTMLDiagnostics } from './diagnostics-sink';

/** ANSI style attributes */
export interface AnsiStyle {
  color?: string;
  bgColor?: string;
  bold?: boolean;
  dim?: boolean;
  underline?: boolean;
  blink?: boolean;
}

/** Cell in the buffer */
interface BufferCell {
  char: string;
  style: AnsiStyle;
}

/** ANSI Buffer for terminal rendering */
export class AnsiBuffer {
  readonly width: number;
  readonly height: number;
  private traceId?: string;

  private buffer: BufferCell[][];
  private defaultStyle: AnsiStyle;

  constructor(width?: number, height?: number, traceId?: string) {
    this.width = width ?? TERMINAL.WIDTH;
    this.height = height ?? TERMINAL.HEIGHT;
    this.traceId = traceId;
    this.defaultStyle = {};
    this.buffer = this.createEmptyBuffer();
  }

  /**
   * Create an empty buffer filled with spaces.
   */
  private createEmptyBuffer(): BufferCell[][] {
    return Array.from({ length: this.height }, () =>
      Array.from({ length: this.width }, () => ({
        char: ' ',
        style: {},
      }))
    );
  }

  /**
   * Write a single character at the specified position.
   * Returns the number of columns written (1 for normal, 2 for wide chars).
   */
  write(x: number, y: number, char: string, style?: AnsiStyle): number {
    // Hard clip: ignore anything outside bounds
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
      getTMLDiagnostics().logEvent(
        'TML_CLIP',
        `Character '${char}' clipped at (${x},${y}) - outside buffer bounds`,
        'WARN',
        {
          x,
          y,
          char,
          traceId: this.traceId,
          causality: this.traceId
            ? `RenderStep:${this.traceId} -> TML_CLIP at (${x},${y})`
            : undefined,
          impact: 'Character not rendered',
        }
      );
      return 0;
    }

    const charWidth = getStringWidth(char);

    // Wide character clip check
    if (charWidth === 2 && x + 1 >= this.width) {
      getTMLDiagnostics().logEvent(
        'TML_CLIP',
        `Wide character '${char}' clipped at boundary (${x},${y})`,
        'WARN',
        {
          x,
          y,
          char,
          traceId: this.traceId,
          causality: this.traceId
            ? `RenderStep:${this.traceId} -> TML_CLIP at (${x},${y})`
            : undefined,
          impact: 'Wide character truncated at terminal boundary',
        }
      );
      return 0;
    }

    // Write the character
    this.buffer[y][x] = {
      char,
      style: style || this.defaultStyle,
    };

    // If wide character, mark the next cell as occupied (but don't write)
    if (charWidth === 2 && x + 1 < this.width) {
      // Wide chars occupy 2 columns, mark second as continuation
      this.buffer[y][x + 1] = {
        char: '', // Empty marker for continuation
        style: { ...style, _wideContinuation: true } as AnsiStyle,
      };
    }

    return charWidth;
  }

  /**
   * Write a line of text starting at the specified position.
   * Handles clipping at buffer boundaries.
   */
  writeLine(y: number, text: string, startX = 0, style?: AnsiStyle): void {
    if (y < 0 || y >= this.height) {
      return;
    }

    let currentX = startX;

    for (const char of text) {
      if (currentX >= this.width) {
        break;
      }

      const written = this.write(currentX, y, char, style);
      currentX += written || 1;
    }
  }

  /**
   * Write text with automatic wrapping.
   * Returns the next Y position after writing.
   */
  writeWrapped(
    x: number,
    y: number,
    maxWidth: number,
    text: string,
    style?: AnsiStyle
  ): number {
    if (y >= this.height) {
      return this.height;
    }

    const lines = this.wrapText(text, maxWidth);
    let currentY = y;

    for (const line of lines) {
      if (currentY >= this.height) {
        break;
      }
      this.writeLine(currentY, line, x, style);
      currentY++;
    }

    return currentY;
  }

  /**
   * Simple text wrapping that respects the max width.
   */
  private wrapText(text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    const paragraphs = text.split('\n');

    for (const paragraph of paragraphs) {
      if (getStringWidth(paragraph) <= maxWidth) {
        lines.push(paragraph);
        continue;
      }

      let currentLine = '';
      let currentWidth = 0;

      for (const char of paragraph) {
        const charWidth = getStringWidth(char);

        if (currentWidth + charWidth > maxWidth) {
          lines.push(currentLine);
          currentLine = char;
          currentWidth = charWidth;
        } else {
          currentLine += char;
          currentWidth += charWidth;
        }
      }

      if (currentLine) {
        lines.push(currentLine);
      }
    }

    return lines.length > 0 ? lines : [''];
  }

  /**
   * Fill a rectangular region with a character.
   */
  fillRect(
    x: number,
    y: number,
    width: number,
    height: number,
    char: string,
    style?: AnsiStyle
  ): void {
    for (let row = y; row < y + height && row < this.height; row++) {
      for (let col = x; col < x + width && col < this.width; col++) {
        if (row >= 0 && col >= 0) {
          this.write(col, row, char, style);
        }
      }
    }
  }

  /**
   * Draw a horizontal line.
   */
  drawHLine(y: number, x: number, width: number, char: string, style?: AnsiStyle): void {
    for (let col = x; col < x + width && col < this.width; col++) {
      if (col >= 0 && y >= 0 && y < this.height) {
        this.write(col, y, char, style);
      }
    }
  }

  /**
   * Draw a vertical line.
   */
  drawVLine(x: number, y: number, height: number, char: string, style?: AnsiStyle): void {
    for (let row = y; row < y + height && row < this.height; row++) {
      if (row >= 0 && x >= 0 && x < this.width) {
        this.write(x, row, char, style);
      }
    }
  }

  /**
   * Get the character at a specific position.
   */
  getChar(x: number, y: number): string {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
      return ' ';
    }
    return this.buffer[y][x].char;
  }

  /**
   * Get the style at a specific position.
   */
  getStyle(x: number, y: number): AnsiStyle {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
      return {};
    }
    return this.buffer[y][x].style;
  }

  /**
   * Render the buffer to a string with ANSI color codes.
   */
  render(): string {
    const lines: string[] = [];

    for (let y = 0; y < this.height; y++) {
      let line = '';
      let currentStyle: AnsiStyle = {};

      for (let x = 0; x < this.width; x++) {
        const cell = this.buffer[y][x];

        // Skip wide character continuation cells
        if (cell.char === '' && (cell.style as AnsiStyle & { _wideContinuation?: boolean })._wideContinuation) {
          continue;
        }

        // Check if style changed
        if (this.styleChanged(currentStyle, cell.style)) {
          line += this.renderStyle(cell.style);
          currentStyle = cell.style;
        }

        line += cell.char || ' ';
      }

      // Reset style at end of line
      if (currentStyle.color || currentStyle.bold || currentStyle.dim ||
          currentStyle.underline || currentStyle.blink || currentStyle.bgColor) {
        line += ANSI_RESET;
      }

      lines.push(line);
    }

    return lines.join('\n');
  }

  /**
   * Generate a clean ASCII snapshot without ANSI codes.
   */
  snapshot(): string {
    const lines: string[] = [];

    for (let y = 0; y < this.height; y++) {
      let line = '';
      for (let x = 0; x < this.width; x++) {
        const cell = this.buffer[y][x];
        // Skip wide character continuation cells
        if (cell.char === '' && (cell.style as AnsiStyle & { _wideContinuation?: boolean })._wideContinuation) {
          continue;
        }
        line += cell.char || ' ';
      }
      lines.push(line);
    }

    return lines.join('\n');
  }

  /**
   * Clear the entire buffer.
   */
  clear(): void {
    this.buffer = this.createEmptyBuffer();
  }

  /**
   * Check if two styles are different.
   */
  private styleChanged(a: AnsiStyle, b: AnsiStyle): boolean {
    return (
      a.color !== b.color ||
      a.bgColor !== b.bgColor ||
      a.bold !== b.bold ||
      a.dim !== b.dim ||
      a.underline !== b.underline ||
      a.blink !== b.blink
    );
  }

  /**
   * Render style to ANSI escape codes.
   * Supports 256-color codes (\u001b[38;5;Nm for fg, \u001b[48;5;Nm for bg)
   * and standard ANSI colors.
   */
  private renderStyle(style: AnsiStyle): string {
    const codes: string[] = [];

    if (style.bold) {
      codes.push('\u001b[1m');
    }
    if (style.dim) {
      codes.push('\u001b[2m');
    }
    if (style.underline) {
      codes.push('\u001b[4m');
    }
    if (style.blink) {
      codes.push('\u001b[5m');
    }

    // Handle foreground color
    if (style.color) {
      // Check if it's already an escape code (starts with \u001b[)
      if (style.color.startsWith('\u001b[')) {
        codes.push(style.color);
      } else if (ANSI_ESCAPE_CODES[style.color]) {
        // Standard named color
        codes.push(ANSI_ESCAPE_CODES[style.color]);
      }
    }

    // Handle background color
    if (style.bgColor) {
      // Check if it's already an escape code (starts with \u001b[)
      if (style.bgColor.startsWith('\u001b[')) {
        codes.push(style.bgColor);
      } else if (ANSI_ESCAPE_CODES[style.bgColor]) {
        // Standard named color - convert fg to bg by replacing [3 with [4
        const bgColorCode = ANSI_ESCAPE_CODES[style.bgColor]?.replace('[3', '[4');
        if (bgColorCode) {
          codes.push(bgColorCode);
        }
      }
    }

    if (codes.length === 0) {
      return ANSI_RESET;
    }

    return codes.join('');
  }

  /**
   * Get a rectangular region of the buffer.
   */
  getRegion(x: number, y: number, width: number, height: number): string[][] {
    const region: string[][] = [];

    for (let row = y; row < y + height && row < this.height; row++) {
      const line: string[] = [];
      for (let col = x; col < x + width && col < this.width; col++) {
        if (row >= 0 && col >= 0) {
          line.push(this.buffer[row][col].char);
        } else {
          line.push(' ');
        }
      }
      region.push(line);
    }

    return region;
  }

  /**
   * Calculate current pixel density (non-space characters / total cells).
   */
  calculatePixelDensity(): number {
    let nonSpaceCount = 0;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const char = this.buffer[y][x].char;
        if (char && char !== ' ' && char !== '') {
          nonSpaceCount++;
        }
      }
    }
    return nonSpaceCount / (this.width * this.height);
  }

  /**
   * Record pixel density to telemetry (call after render).
   */
  recordPixelDensity(): void {
    const density = this.calculatePixelDensity();
    getTMLDiagnostics().recordPixelDensity(density);
  }
}

/** Create a new ANSI buffer */
export function createBuffer(): AnsiBuffer {
  return new AnsiBuffer();
}
