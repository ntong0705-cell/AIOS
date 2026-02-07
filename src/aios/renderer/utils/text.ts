/**
 * AIOS Renderer Text Utilities
 * Helper functions for CJK width calculation, text cropping, wrapping, and truncation.
 *
 * These functions are pure and do not depend on Ink, making them reusable
 * in server contexts and other non-React environments.
 */

import stringWidth from 'string-width';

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

    const tokens = paragraph.split(/(\s+)/);

    for (const token of tokens) {
      if (!token) continue;

      const tokenWidth = getStringWidth(token);

      if (tokenWidth > maxWidth) {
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
        lines.push(currentLine);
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
 * Reuses cropString for the core cropping logic.
 */
export function truncateText(text: string, maxWidth: number, ellipsis = '…'): string {
  const textWidth = getStringWidth(text);
  if (textWidth <= maxWidth) {
    return text;
  }

  const ellipsisWidth = getStringWidth(ellipsis);
  const availableWidth = maxWidth - ellipsisWidth;

  return cropString(text, availableWidth) + ellipsis;
}

/**
 * Pad a string to a specific display width.
 * Handles CJK characters correctly.
 */
export function padToWidth(
  str: string,
  targetWidth: number,
  align: 'left' | 'right' | 'center' = 'left'
): string {
  const currentWidth = getStringWidth(str);
  const paddingNeeded = targetWidth - currentWidth;

  if (paddingNeeded <= 0) {
    return str;
  }

  const leftPad =
    align === 'center'
      ? Math.floor(paddingNeeded / 2)
      : align === 'right'
        ? paddingNeeded
        : 0;
  const rightPad = paddingNeeded - leftPad;

  return ' '.repeat(leftPad) + str + ' '.repeat(rightPad);
}
