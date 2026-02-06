/**
 * AIOS Renderer Utilities
 * Helper functions for CJK width calculation, cropping, and border rendering.
 */

import stringWidth from 'string-width';

// Border character definitions for different styles
export const BORDER_CHARS = {
  single: {
    topLeft: '┌',
    topRight: '┐',
    bottomLeft: '└',
    bottomRight: '┘',
    horizontal: '─',
    vertical: '│',
  },
  double: {
    topLeft: '╔',
    topRight: '╗',
    bottomLeft: '╚',
    bottomRight: '╝',
    horizontal: '═',
    vertical: '║',
  },
  round: {
    topLeft: '╭',
    topRight: '╮',
    bottomLeft: '╰',
    bottomRight: '╯',
    horizontal: '─',
    vertical: '│',
  },
  classic: {
    topLeft: '+',
    topRight: '+',
    bottomLeft: '+',
    bottomRight: '+',
    horizontal: '-',
    vertical: '|',
  },
} as const;

export type BorderStyle = keyof typeof BORDER_CHARS;

/**
 * Calculate the display width of a string, accounting for CJK characters.
 * Uses string-width library for accurate width calculation.
 */
export function getStringWidth(str: string): number {
  return stringWidth(str);
}

/**
 * Crop a string to fit within a specified column width.
 * Handles CJK characters correctly by using string-width.
 */
export function cropString(str: string, maxWidth: number): string {
  if (getStringWidth(str) <= maxWidth) {
    return str;
  }

  let result = '';
  let width = 0;

  for (const char of str) {
    const charWidth = getStringWidth(char);
    if (width + charWidth > maxWidth) {
      break;
    }
    result += char;
    width += charWidth;
  }

  return result;
}

/**
 * Wrap text into lines that fit within a specified width.
 * Handles CJK characters and respects word boundaries when possible.
 */
export function wrapText(text: string, maxWidth: number): string[] {
  if (!text) return [''];

  const lines: string[] = [];
  const paragraphs = text.split('\n');

  for (const paragraph of paragraphs) {
    if (getStringWidth(paragraph) <= maxWidth) {
      lines.push(paragraph);
      continue;
    }

    let currentLine = '';
    let currentWidth = 0;

    // Split by words while capturing whitespace as separate tokens
    const tokens = paragraph.split(/(\s+)/);

    for (const token of tokens) {
      // Skip empty tokens
      if (!token) continue;

      const tokenWidth = getStringWidth(token);

      if (tokenWidth > maxWidth) {
        // Token is longer than max width, need to break it (for non-whitespace tokens)
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
          currentWidth = 0;
        }

        for (const char of token) {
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
      } else if (currentWidth + tokenWidth > maxWidth) {
        // Adding this token would exceed maxWidth
        lines.push(currentLine);
        // Don't start a new line with just whitespace
        if (token.trim().length > 0) {
          currentLine = token;
          currentWidth = tokenWidth;
        } else {
          currentLine = '';
          currentWidth = 0;
        }
      } else {
        currentLine += token;
        currentWidth += tokenWidth;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [''];
}

/**
 * Truncate text with ellipsis if it exceeds max width.
 */
export function truncateText(text: string, maxWidth: number, ellipsis = '…'): string {
  const textWidth = getStringWidth(text);
  if (textWidth <= maxWidth) {
    return text;
  }

  const ellipsisWidth = getStringWidth(ellipsis);
  const availableWidth = maxWidth - ellipsisWidth;

  let result = '';
  let width = 0;

  for (const char of text) {
    const charWidth = getStringWidth(char);
    if (width + charWidth > availableWidth) {
      break;
    }
    result += char;
    width += charWidth;
  }

  return result + ellipsis;
}

/**
 * Pad a string to a specific display width.
 * Handles CJK characters correctly.
 */
export function padToWidth(str: string, targetWidth: number, align: 'left' | 'right' | 'center' = 'left'): string {
  const currentWidth = getStringWidth(str);
  const paddingNeeded = targetWidth - currentWidth;

  if (paddingNeeded <= 0) {
    return str;
  }

  const leftPad = align === 'center' ? Math.floor(paddingNeeded / 2)
    : align === 'right' ? paddingNeeded
      : 0;
  const rightPad = paddingNeeded - leftPad;

  return ' '.repeat(leftPad) + str + ' '.repeat(rightPad);
}

/**
 * Crop ANSI output to fixed dimensions.
 * Splits output into lines and crops to width x height.
 */
export function cropToDimensions(output: string, width: number, height: number): string {
  const lines = output.split('\n');
  const croppedLines: string[] = [];

  for (let i = 0; i < height; i++) {
    if (i >= lines.length) {
      // Fill remaining lines with spaces
      croppedLines.push(' '.repeat(width));
      continue;
    }

    const line = lines[i];
    const lineWidth = getStringWidth(line);

    if (lineWidth > width) {
      // Crop line to width
      croppedLines.push(cropString(line, width));
    } else if (lineWidth < width) {
      // Pad line to width
      croppedLines.push(line + ' '.repeat(width - lineWidth));
    } else {
      croppedLines.push(line);
    }
  }

  return croppedLines.join('\n');
}

/**
 * Get border characters for a specific style.
 *
 * @param style - The border style to use (single, double, round, classic)
 * @returns The border character set for the given style
 * @throws Error if the style is invalid
 */
export function getBorderChars(style: BorderStyle = 'single') {
  const chars = BORDER_CHARS[style];
  if (!chars) {
    throw new Error(`Invalid border style: ${style}. Valid styles are: ${Object.keys(BORDER_CHARS).join(', ')}`);
  }
  return chars;
}

/**
 * Create a horizontal border line.
 */
export function createHorizontalBorder(width: number, style: BorderStyle, isTop = true): string {
  const chars = getBorderChars(style);
  const horizontal = chars.horizontal.repeat(Math.max(0, width - 2));
  return isTop
    ? chars.topLeft + horizontal + chars.topRight
    : chars.bottomLeft + horizontal + chars.bottomRight;
}

/**
 * Create a title bar with centered title.
 */
export function createTitleBar(width: number, style: BorderStyle, title: string): string {
  const chars = getBorderChars(style);
  const maxTitleWidth = Math.max(0, width - 4); // Account for borders and spaces
  const displayTitle = cropString(title, maxTitleWidth);
  const paddedTitle = padToWidth(displayTitle, maxTitleWidth, 'center');

  return chars.topLeft + ' ' + paddedTitle + ' ' + chars.topRight;
}
