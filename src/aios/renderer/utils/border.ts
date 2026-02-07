/**
 * AIOS Renderer Border Utilities
 * Border character definitions and border creation functions.
 *
 * Note: BORDER_CHARS and BorderStyle are now defined in protocol/constants.ts
 * to ensure consistency across the entire system. This file re-exports them
 * for backward compatibility and provides additional utility functions.
 */

import { cropString, padToWidth } from './text';

// Re-export from protocol for single source of truth
import { BORDER_CHARS, type BorderStyle } from '../../protocol';
export { BORDER_CHARS, type BorderStyle };

// Additional classic style not in protocol (for renderer-specific use)
const CLASSIC_CHARS = {
  topLeft: '+',
  topRight: '+',
  bottomLeft: '+',
  bottomRight: '+',
  horizontal: '-',
  vertical: '|',
};

/**
 * Get border characters for a specific style.
 * Supports 'classic' style in addition to protocol-defined styles.
 */
export function getBorderChars(style: BorderStyle | 'classic' = 'single') {
  if (style === 'classic') {
    return CLASSIC_CHARS;
  }
  const chars = BORDER_CHARS[style];
  if (!chars) {
    throw new Error(`Invalid border style: ${style}. Valid styles are: ${Object.keys(BORDER_CHARS).join(', ')}, classic`);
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
