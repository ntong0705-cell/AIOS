/**
 * ANSI Escape Sequence Stripper
 *
 * Removes terminal control sequences from output for clean snapshots.
 * Uses the battle-tested strip-ansi library for complete ANSI removal.
 */

import stripAnsi from 'strip-ansi';

/**
 * Strip ANSI escape sequences from output.
 * Removes cursor positioning, colors, and all terminal control sequences.
 *
 * @param output The string containing ANSI escape sequences
 * @returns The cleaned string without ANSI codes, or empty string if input is not a string
 */
export function stripAnsiSequences(output: string): string {
  if (typeof output !== 'string') {
    return '';
  }
  return stripAnsi(output);
}
