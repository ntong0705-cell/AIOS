/**
 * AIOS Renderer Border Utilities
 * Border character definitions and border creation functions.
 */

import { cropString, padToWidth } from './text';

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
  none: {
    topLeft: '',
    topRight: '',
    bottomLeft: '',
    bottomRight: '',
    horizontal: '',
    vertical: '',
  },
} as const;

export type BorderStyle = keyof typeof BORDER_CHARS;

/**
 * Get border characters for a specific style.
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
