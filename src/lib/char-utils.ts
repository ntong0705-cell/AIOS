import stringWidth from 'string-width';
import stripAnsi from 'strip-ansi';
import wrapAnsi from 'wrap-ansi';

/**
 * Determines if a character should occupy 2 grid cells in a monospace terminal environment.
 * Uses string-width library for accurate width calculation, ensuring consistency with getStringWidth.
 */
export function isWideChar(char: string): boolean {
  if (!char) return false;
  // Use string-width for consistent width calculation
  return stringWidth(char) === 2;
}

/**
 * Calculates the total visual width of a string in a terminal grid.
 * Accounts for ANSI escape codes (0 width) and wide characters (2 width).
 * Uses string-width library for accurate calculation.
 */
export function getStringWidth(text: string): number {
  if (!text) return 0;
  return stringWidth(text);
}

/**
 * Crops a string to a specific visual width.
 * Correctly handles multi-byte and wide characters.
 * Uses string-width for accurate width calculation.
 */
export function cropString(text: string, maxWidth: number): string {
  if (!text || maxWidth <= 0) return '';
  if (getStringWidth(text) <= maxWidth) return text;

  let result = '';
  let currentWidth = 0;

  for (const char of text) {
    const charWidth = stringWidth(char);
    if (currentWidth + charWidth > maxWidth) break;
    result += char;
    currentWidth += charWidth;
  }

  return result;
}

/**
 * Wraps text into lines based on a maximum visual width.
 * Uses wrap-ansi library for accurate wrapping with ANSI support.
 */
export function wrapText(text: string, maxWidth: number): string[] {
  if (!text) return [''];
  if (maxWidth <= 0) return [text];

  // wrap-ansi wraps text while preserving ANSI codes
  const wrapped = wrapAnsi(text, maxWidth, {
    hard: true,
    trim: false,
    wordWrap: true,
  });

  return wrapped.split('\n');
}

/**
 * Pads a string to a target visual width.
 */
export function padToWidth(
  text: string,
  width: number,
  align: 'left' | 'right' | 'center' = 'left',
  char: string = ' '
): string {
  const currentWidth = getStringWidth(text);
  if (currentWidth >= width) return text;

  const totalPadding = width - currentWidth;
  if (align === 'left') {
    return text + char.repeat(totalPadding);
  } else if (align === 'right') {
    return char.repeat(totalPadding) + text;
  } else {
    const leftPadding = Math.floor(totalPadding / 2);
    const rightPadding = totalPadding - leftPadding;
    return char.repeat(leftPadding) + text + char.repeat(rightPadding);
  }
}

// Re-export stripAnsi for convenience
export { stripAnsi };
