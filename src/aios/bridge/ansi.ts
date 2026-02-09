/**
 * AIOS Bridge ANSI Utilities
 * ANSI color codes and formatting utilities for server-side rendering.
 *
 * The canonical ANSI escape code definitions live in protocol/constants.
 * This module re-exports them for backward compatibility and provides
 * higher-level formatting helpers.
 */

import { ANSI_ESCAPE_CODES, ANSI_RESET } from '../protocol/constants';

/** ANSI color codes mapping (re-exported from protocol) */
export { ANSI_ESCAPE_CODES as ANSI_COLORS, ANSI_RESET } from '../protocol/constants';

/** ANSI bold code */
export const ANSI_BOLD = '\u001b[1m';

/**
 * Apply color to text using ANSI codes.
 */
export function colorize(text: string, color?: string): string {
  if (!color) return text;
  const colorCode = ANSI_ESCAPE_CODES[color];
  if (!colorCode) return text;
  return colorCode + text + ANSI_RESET;
}

/**
 * Apply bold formatting to text.
 */
export function bold(text: string): string {
  return ANSI_BOLD + text + ANSI_RESET;
}

/**
 * Apply color and bold formatting.
 */
export function style(text: string, color?: string, isBold?: boolean): string {
  if (!isBold && !color) return text;

  const prefix = (isBold ? ANSI_BOLD : '') + (color && ANSI_ESCAPE_CODES[color] ? ANSI_ESCAPE_CODES[color] : '');
  return prefix ? prefix + text + ANSI_RESET : text;
}
