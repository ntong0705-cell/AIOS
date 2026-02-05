/**
 * Grid Utilities
 * Shared functions for normalizing and processing terminal grids.
 */

import { padLine, truncateToWidth } from '../renderer/components';

/**
 * Normalize output to exactly width x height grid
 * Basic version for display.ts (no ANSI handling)
 */
export function normalizeGrid(
  output: string,
  width: number,
  height: number
): string[] {
  const lines = output.split('\n');
  const normalized: string[] = [];

  for (let i = 0; i < height; i++) {
    const line = lines[i] || '';
    // Pad or truncate to exact width
    const normalizedLine = line.padEnd(width, ' ').slice(0, width);
    normalized.push(normalizedLine);
  }

  return normalized;
}

// ANSI escape code stripper for clean ASCII output
const ANSI_REGEX = /\u001b\[[0-9;]*[a-zA-Z]/g;

/**
 * Strip ANSI escape codes from string
 */
export function stripAnsiCodes(str: string): string {
  return str.replace(ANSI_REGEX, '');
}

/**
 * Normalize snapshot to exactly width x height grid
 * Enhanced version for engine.tsx (handles ANSI codes)
 */
export function normalizeSnapshot(
  output: string,
  width: number,
  height: number
): string {
  const lines = output.split('\n');
  const normalized: string[] = [];

  for (let i = 0; i < height; i++) {
    const rawLine = lines[i] || '';
    // Strip ANSI before calculating width for normalization
    const cleanLine = stripAnsiCodes(rawLine);
    const truncated = truncateToWidth(cleanLine, width);
    const normalizedLine = padLine(truncated, width);
    normalized.push(normalizedLine);
  }

  return normalized.join('\n');
}
