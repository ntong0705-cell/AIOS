/**
 * ANSI Escape Sequence Stripper
 *
 * Removes terminal control sequences from output for clean snapshots.
 * These sequences are not needed for static rendering.
 */

/** ANSI escape patterns to remove from output */
const ANSI_PATTERNS = [
  // Cursor hide/show sequences (ESC[?25h, ESC[?25l)
  /\u001B\[\?25[hl]/g,
  // Cursor positioning sequences (ESC[row;colH or ESC[row;colf)
  /\u001B\[\d*;?\d*[Hf]/g,
  // Cursor up/down/forward/backward sequences
  /\u001B\[[0-9]*[ABCD]/g,
  // Erase display/line sequences
  /\u001B\[[0-2]?[JK]/g,
  // Scroll region sequences
  /\u001B\[[0-9]*;?[0-9]*[r]/g,
  // Save/restore cursor sequences
  /\u001B[78]/g,
  // Clear screen sequences
  /\u001B\[2J/g,
] as const;

/**
 * Strip ANSI escape sequences that are not needed for snapshots.
 * Removes cursor positioning and other terminal control sequences.
 */
export function stripAnsiSequences(output: string): string {
  return ANSI_PATTERNS.reduce((cleaned, pattern) => cleaned.replace(pattern, ''), output);
}
