/**
 * AIOS Bridge ANSI Utilities
 * ANSI color codes and formatting utilities for server-side rendering.
 */

/** ANSI color codes mapping */
export const ANSI_COLORS: Record<string, string> = {
  black: '\u001b[30m',
  red: '\u001b[31m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  blue: '\u001b[34m',
  magenta: '\u001b[35m',
  cyan: '\u001b[36m',
  white: '\u001b[37m',
  gray: '\u001b[90m',
  grey: '\u001b[90m',
  brightRed: '\u001b[91m',
  brightGreen: '\u001b[92m',
  brightYellow: '\u001b[93m',
  brightBlue: '\u001b[94m',
  brightMagenta: '\u001b[95m',
  brightCyan: '\u001b[96m',
  brightWhite: '\u001b[97m',
};

/** ANSI reset code */
export const ANSI_RESET = '\u001b[0m';

/** ANSI bold code */
export const ANSI_BOLD = '\u001b[1m';

/**
 * Apply color to text using ANSI codes.
 */
export function colorize(text: string, color?: string): string {
  if (!color) return text;
  const colorCode = ANSI_COLORS[color];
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

  const prefix = (isBold ? ANSI_BOLD : '') + (color && ANSI_COLORS[color] ? ANSI_COLORS[color] : '');
  return prefix ? prefix + text + ANSI_RESET : text;
}
