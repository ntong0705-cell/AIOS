/**
 * AIOS Renderer Compact Mode Utilities
 * Helpers for minimal terminal displays (30x20 grid).
 */

import type { BorderStyle } from './border';

/**
 * Calculate compact spacing values for minimal terminal displays.
 *
 * In compact mode, padding and margins are minimized to maximize
 * usable space in the 30x20 grid.
 */
export function getCompactSpacing(normalValue: number, compact?: boolean): number {
  if (!compact) return normalValue;
  return Math.max(0, Math.floor(normalValue / 2));
}

/**
 * Adjust border style for compact mode.
 * In compact mode, uses 'classic' style for minimal visual overhead.
 */
export function getCompactBorderStyle(
  requestedStyle: BorderStyle | undefined,
  compact?: boolean
): BorderStyle | 'classic' | undefined {
  if (!compact) return requestedStyle;
  // In compact mode, default to classic for minimal overhead
  return requestedStyle || 'classic';
}

/**
 * Calculate available content dimensions for a box in compact mode.
 */
export function calculateCompactContentDimensions(
  width: number | undefined,
  height: number | undefined,
  borderStyle: BorderStyle | undefined,
  padding: number,
  compact?: boolean
): { contentWidth: number | undefined; contentHeight: number | undefined } {
  const borderWidth = borderStyle ? 2 : 0;
  const effectivePadding = getCompactSpacing(padding, compact);

  const contentWidth =
    width !== undefined
      ? Math.max(0, width - borderWidth - effectivePadding * 2)
      : undefined;

  const contentHeight =
    height !== undefined
      ? Math.max(0, height - borderWidth - effectivePadding * 2)
      : undefined;

  return { contentWidth, contentHeight };
}
