/**
 * AIOS Bridge Display
 * Terminal output management - renders 30x20 snapshot to terminal without flickering.
 */

import { logger } from './logger';
import { normalizeGrid } from '../lib/grid-utils';

// Grid dimensions
export const GRID_WIDTH = 30;
export const GRID_HEIGHT = 20;

// ANSI escape codes
const ANSI = {
  // Clear entire screen and move cursor to 0,0
  CLEAR_SCREEN: '\u001b[2J\u001b[H',
  // Alternative: reset terminal
  RESET_TERMINAL: '\u001bc',
  // Move cursor to 0,0 (home)
  CURSOR_HOME: '\u001b[H',
  // Hide cursor
  HIDE_CURSOR: '\u001b[?25l',
  // Show cursor
  SHOW_CURSOR: '\u001b[?25h',
  // Clear from cursor to end of screen
  CLEAR_TO_END: '\u001b[0J',
  // Clear line
  CLEAR_LINE: '\u001b[2K',
};

// Track cursor state
let isCursorHidden = false;

/**
 * Initialize the display
 * - Hide cursor
 * - Clear screen
 * - Set up exit handlers
 */
export function initDisplay(): void {
  logger.debug('Initializing display');

  // Hide cursor
  process.stdout.write(ANSI.HIDE_CURSOR);
  isCursorHidden = true;

  // Clear screen
  process.stdout.write(ANSI.CLEAR_SCREEN);

  // Ensure cursor is restored on exit
  setupExitHandlers();
}

/**
 * Clean up display on exit
 * - Show cursor
 * - Reset terminal state
 */
export function cleanupDisplay(): void {
  logger.debug('Cleaning up display');

  if (isCursorHidden) {
    process.stdout.write(ANSI.SHOW_CURSOR);
    isCursorHidden = false;
  }
}

/**
 * Setup exit handlers to ensure clean terminal state
 */
function setupExitHandlers(): void {
  const cleanup = () => {
    cleanupDisplay();
    process.exit(0);
  };

  process.on('exit', cleanupDisplay);
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', err);
    cleanupDisplay();
    process.exit(1);
  });
}


/**
 * Render a snapshot to the terminal
 * Uses ANSI codes to minimize flickering:
 * 1. Move cursor to home position
 * 2. Write each line (overwrites existing content)
 */
export function renderSnapshot(snapshot: string): void {
  const lines = normalizeGrid(snapshot, GRID_WIDTH, GRID_HEIGHT);

  // Move cursor to home (0,0)
  process.stdout.write(ANSI.CURSOR_HOME);

  // Write each line
  for (let i = 0; i < lines.length; i++) {
    // For first line, just write
    // For subsequent lines, move to next line
    if (i > 0) {
      process.stdout.write('\n');
    }
    process.stdout.write(lines[i]);
  }

  // Flush stdout to ensure immediate display
  // Note: process.stdout is synchronous by default in Node.js
}

/**
 * Clear the screen without rendering new content
 */
export function clearScreen(): void {
  process.stdout.write(ANSI.CLEAR_SCREEN);
}

/**
 * Show the cursor (for debugging or on exit)
 */
export function showCursor(): void {
  process.stdout.write(ANSI.SHOW_CURSOR);
  isCursorHidden = false;
}

/**
 * Hide the cursor
 */
export function hideCursor(): void {
  process.stdout.write(ANSI.HIDE_CURSOR);
  isCursorHidden = true;
}
