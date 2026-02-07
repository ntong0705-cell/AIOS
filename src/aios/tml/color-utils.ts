/**
 * TML Color Utilities
 * Color conversion tools for ANSI color support.
 */

import { ANSI_COLORS } from '../bridge/ansi';

/** Built-in color name to ANSI code mapping */
export const NAMED_COLORS: Record<string, string> = {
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

/** Bright color names for heat calculation */
const BRIGHT_COLOR_NAMES = new Set([
  'brightRed', 'brightGreen', 'brightYellow', 'brightBlue',
  'brightMagenta', 'brightCyan', 'brightWhite'
]);

/**
 * Parse color input and return ANSI escape code.
 * Supports: named colors, hex colors (#RRGGBB), and 256-color indices (0-255).
 */
export function parseColor(input: string): string {
  const trimmed = input.trim();

  // Named color
  if (NAMED_COLORS[trimmed]) {
    return NAMED_COLORS[trimmed];
  }

  // Hex color (#RRGGBB)
  if (trimmed.startsWith('#')) {
    const index = hexTo256(trimmed);
    return indexToAnsiFg(index);
  }

  // 256-color index (0-255)
  const index = parseInt(trimmed, 10);
  if (!isNaN(index) && index >= 0 && index <= 255) {
    return indexToAnsiFg(index);
  }

  // Fallback: return empty string for invalid color
  return '';
}

/**
 * Parse background color input and return ANSI escape code.
 * Supports: named colors, hex colors (#RRGGBB), and 256-color indices (0-255).
 */
export function parseBgColor(input: string): string {
  const trimmed = input.trim();

  // Named color
  if (NAMED_COLORS[trimmed]) {
    // Convert foreground code to background code by replacing [3 with [4
    return NAMED_COLORS[trimmed].replace('[3', '[4');
  }

  // Hex color (#RRGGBB)
  if (trimmed.startsWith('#')) {
    const index = hexTo256(trimmed);
    return indexToAnsiBg(index);
  }

  // 256-color index (0-255)
  const index = parseInt(trimmed, 10);
  if (!isNaN(index) && index >= 0 && index <= 255) {
    return indexToAnsiBg(index);
  }

  // Fallback: return empty string for invalid color
  return '';
}

/**
 * Convert hex color (#RRGGBB) to 256-color index (0-255).
 * Uses the standard 6x6x6 color cube (16-231) and grayscale (232-255).
 */
export function hexTo256(hex: string): number {
  // Remove # prefix
  const cleanHex = hex.replace('#', '');

  // Parse RGB values
  let r: number, g: number, b: number;

  if (cleanHex.length === 6) {
    r = parseInt(cleanHex.substring(0, 2), 16);
    g = parseInt(cleanHex.substring(2, 4), 16);
    b = parseInt(cleanHex.substring(4, 6), 16);
  } else if (cleanHex.length === 3) {
    // Shorthand form (#RGB)
    r = parseInt(cleanHex[0] + cleanHex[0], 16);
    g = parseInt(cleanHex[1] + cleanHex[1], 16);
    b = parseInt(cleanHex[2] + cleanHex[2], 16);
  } else {
    // Invalid hex, return default color (white)
    return 15;
  }

  // Check if grayscale (R, G, B are very close)
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 20) {
    // Map to grayscale range (232-255)
    const gray = Math.round(((r + g + b) / 3) / 255 * 23);
    return 232 + Math.min(23, gray);
  }

  // Map to 6x6x6 color cube (16-231)
  // Each component is mapped to 0-5 range
  const r6 = Math.round((r / 255) * 5);
  const g6 = Math.round((g / 255) * 5);
  const b6 = Math.round((b / 255) * 5);

  return 16 + (r6 * 36) + (g6 * 6) + b6;
}

/**
 * Convert 256-color index to ANSI foreground color code.
 */
export function indexToAnsiFg(index: number): string {
  if (index < 0 || index > 255) {
    return '';
  }
  return `\u001b[38;5;${index}m`;
}

/**
 * Convert 256-color index to ANSI background color code.
 */
export function indexToAnsiBg(index: number): string {
  if (index < 0 || index > 255) {
    return '';
  }
  return `\u001b[48;5;${index}m`;
}

/**
 * Check if a color is "bright" for heat calculation.
 * Bright colors include:
 * - Bright color names (brightRed, brightGreen, etc.)
 * - 256-color indices 16-231 with high luminance in the color cube
 * - 256-color grayscale indices 244-255 (light grays/white)
 * - Standard bright ANSI colors (90-97)
 */
export function isBrightColor(color: string): boolean {
  const trimmed = color.trim();

  // Check named bright colors
  if (BRIGHT_COLOR_NAMES.has(trimmed)) {
    return true;
  }

  // Check if it's a 256-color index
  const index = parseInt(trimmed, 10);
  if (!isNaN(index) && index >= 0 && index <= 255) {
    return isBright256Index(index);
  }

  // Check hex colors
  if (trimmed.startsWith('#')) {
    const index = hexTo256(trimmed);
    return isBright256Index(index);
  }

  return false;
}

/**
 * Check if a 256-color index is bright.
 * - Grayscale range (232-255): indices 244+ are bright
 * - Color cube (16-231): check if the color has high luminance
 */
function isBright256Index(index: number): boolean {
  // Grayscale range (232-255)
  if (index >= 232) {
    // 232 is very dark gray, 255 is white
    // Threshold at 244 for "bright" classification
    return index >= 244;
  }

  // Color cube (16-231)
  if (index >= 16 && index <= 231) {
    // Convert index to RGB in the 6x6x6 cube
    const cubeIndex = index - 16;
    const r = Math.floor(cubeIndex / 36);
    const g = Math.floor((cubeIndex % 36) / 6);
    const b = cubeIndex % 6;

    // Calculate approximate luminance
    // Map 0-5 to 0-255 for luminance calculation
    const rVal = (r * 51);
    const gVal = (g * 51);
    const bVal = (b * 51);

    // Perceived luminance formula: 0.299*R + 0.587*G + 0.114*B
    const luminance = (0.299 * rVal + 0.587 * gVal + 0.114 * bVal) / 255;

    // Threshold at 0.5 for "bright" classification
    return luminance > 0.5;
  }

  // Standard ANSI colors (0-15)
  // Bright colors in this range: 7-15 (white, bright colors)
  // Excluding 8 (bright black/gray) as it's not truly bright
  if (index >= 7 && index <= 15 && index !== 8) {
    return true;
  }

  return false;
}

/**
 * Get the luminance value (0-1) of a color.
 * Useful for heat calculations.
 */
export function getColorLuminance(color: string): number {
  const trimmed = color.trim();

  // Named colors - map to their 256-color equivalents
  if (NAMED_COLORS[trimmed]) {
    const index = namedColorTo256(trimmed);
    return get256Luminance(index);
  }

  // 256-color index
  const index = parseInt(trimmed, 10);
  if (!isNaN(index) && index >= 0 && index <= 255) {
    return get256Luminance(index);
  }

  // Hex colors
  if (trimmed.startsWith('#')) {
    const index = hexTo256(trimmed);
    return get256Luminance(index);
  }

  return 0;
}

/**
 * Convert a named color to its approximate 256-color index.
 */
function namedColorTo256(name: string): number {
  const colorMap: Record<string, number> = {
    black: 0,
    red: 1,
    green: 2,
    yellow: 3,
    blue: 4,
    magenta: 5,
    cyan: 6,
    white: 7,
    gray: 8,
    grey: 8,
    brightRed: 9,
    brightGreen: 10,
    brightYellow: 11,
    brightBlue: 12,
    brightMagenta: 13,
    brightCyan: 14,
    brightWhite: 15,
  };
  return colorMap[name] ?? 7;
}

/**
 * Get luminance of a 256-color index (0-1).
 */
function get256Luminance(index: number): number {
  if (index >= 232) {
    // Grayscale: 232 is dark (0x08), 255 is white (0xee)
    const grayLevel = (index - 232) / 23;
    return grayLevel;
  }

  if (index >= 16) {
    // Color cube
    const cubeIndex = index - 16;
    const r = Math.floor(cubeIndex / 36);
    const g = Math.floor((cubeIndex % 36) / 6);
    const b = cubeIndex % 6;

    const rVal = r * 51;
    const gVal = g * 51;
    const bVal = b * 51;

    return (0.299 * rVal + 0.587 * gVal + 0.114 * bVal) / 255;
  }

  // Standard ANSI colors (0-15)
  const standardLuminance: number[] = [
    0,    // black
    0.25, // red
    0.3,  // green
    0.4,  // yellow
    0.2,  // blue
    0.25, // magenta
    0.3,  // cyan
    0.75, // white
    0.5,  // gray
    0.5,  // bright red
    0.55, // bright green
    0.65, // bright yellow
    0.45, // bright blue
    0.5,  // bright magenta
    0.55, // bright cyan
    1.0,  // bright white
  ];

  return standardLuminance[index] ?? 0.5;
}
