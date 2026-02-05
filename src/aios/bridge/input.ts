/**
 * AIOS Bridge Input
 * Keyboard driver - intercepts raw keypress events and maps to structured UserActions.
 */

import { createInterface, type Interface } from 'node:readline';
import type { UserAction } from '../protocol/schema';
import { logger } from './logger';

// Key sequence constants
const KEYS = {
  // Control characters
  CTRL_C: '\u0003',
  CTRL_D: '\u0004',
  ENTER: '\r',
  NEWLINE: '\n',
  TAB: '\t',
  BACKSPACE: '\u007f',
  ESCAPE: '\u001b',

  // Arrow key sequences
  ARROW_UP: '\u001b[A',
  ARROW_DOWN: '\u001b[B',
  ARROW_RIGHT: '\u001b[C',
  ARROW_LEFT: '\u001b[D',

  // Number keys
  DIGITS: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
};

// Input state
interface InputState {
  currentFocusId: string;
  inputBuffer: string;
}

// Default input state
const defaultState: InputState = {
  currentFocusId: 'menu',
  inputBuffer: '',
};

// Readline interface
let rl: Interface | null = null;

// Input callback
let actionCallback: ((action: UserAction) => void) | null = null;

// Current state
let currentState: InputState = { ...defaultState };

// Track escape sequences
let escapeBuffer = '';
let isInEscapeSequence = false;

/**
 * Initialize the input handler
 */
export function initInput(
  onAction: (action: UserAction) => void,
  options: { focusId?: string } = {}
): void {
  logger.debug('Initializing input handler');

  actionCallback = onAction;
  currentState = {
    ...defaultState,
    currentFocusId: options.focusId || defaultState.currentFocusId,
  };

  // Enable raw mode on stdin
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
  }

  // Create readline interface
  rl = createInterface({
    input: process.stdin,
    terminal: true,
  });

  // Handle keypress events
  process.stdin.on('data', handleKeypress);

  logger.debug(
    'Input handler initialized, focus:',
    currentState.currentFocusId
  );
}

/**
 * Clean up input handler
 */
export function cleanupInput(): void {
  logger.debug('Cleaning up input handler');

  // Restore terminal state
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(false);
  }

  // Remove event listeners
  process.stdin.removeAllListeners('data');

  // Close readline
  if (rl) {
    rl.close();
    rl = null;
  }

  actionCallback = null;
}

/**
 * Set the current focus component ID
 */
export function setFocusId(focusId: string): void {
  logger.debug('Setting focus to:', focusId);
  currentState.currentFocusId = focusId;
}

/**
 * Get the current focus component ID
 */
export function getFocusId(): string {
  return currentState.currentFocusId;
}

/**
 * Handle raw keypress data
 */
function handleKeypress(data: Buffer): void {
  const key = data.toString('utf8');

  logger.debug('Key pressed:', JSON.stringify(key));

  // Check for Ctrl+C (exit)
  if (key === KEYS.CTRL_C) {
    logger.info('Ctrl+C pressed, exiting');
    cleanupInput();
    process.exit(0);
    return;
  }

  // Check for Ctrl+D (exit)
  if (key === KEYS.CTRL_D) {
    logger.info('Ctrl+D pressed, exiting');
    cleanupInput();
    process.exit(0);
    return;
  }

  // Handle escape sequences (arrow keys)
  if (key === KEYS.ESCAPE) {
    isInEscapeSequence = true;
    escapeBuffer = key;
    return;
  }

  if (isInEscapeSequence) {
    escapeBuffer += key;

    // Check for complete escape sequences
    if (escapeBuffer.length >= 3) {
      handleEscapeSequence(escapeBuffer);
      isInEscapeSequence = false;
      escapeBuffer = '';
    }
    return;
  }

  // Handle Enter/Return
  if (key === KEYS.ENTER || key === KEYS.NEWLINE) {
    emitAction({
      type: 'submit',
      componentId: currentState.currentFocusId,
    });
    return;
  }

  // Handle Backspace
  if (key === KEYS.BACKSPACE) {
    emitAction({
      type: 'type',
      componentId: currentState.currentFocusId,
      value: { action: 'backspace' },
    });
    return;
  }

  // Handle Tab (navigation)
  if (key === KEYS.TAB) {
    emitAction({
      type: 'navigation',
      componentId: currentState.currentFocusId,
      value: { direction: 'next' },
    });
    return;
  }

  // Handle digit keys (quick select)
  if (KEYS.DIGITS.includes(key)) {
    emitAction({
      type: 'select',
      componentId: currentState.currentFocusId,
      value: { index: parseInt(key, 10) },
    });
    return;
  }

  // Handle alphanumeric keys (typing)
  if (isPrintable(key)) {
    emitAction({
      type: 'type',
      componentId: currentState.currentFocusId,
      value: { text: key },
    });
    return;
  }

  logger.debug('Unhandled key:', JSON.stringify(key));
}

/**
 * Handle escape sequences (arrow keys)
 */
function handleEscapeSequence(sequence: string): void {
  logger.debug('Escape sequence:', JSON.stringify(sequence));

  switch (sequence) {
    case KEYS.ARROW_UP:
      emitAction({
        type: 'navigation',
        componentId: currentState.currentFocusId,
        value: { direction: 'up' },
      });
      break;

    case KEYS.ARROW_DOWN:
      emitAction({
        type: 'navigation',
        componentId: currentState.currentFocusId,
        value: { direction: 'down' },
      });
      break;

    case KEYS.ARROW_LEFT:
      emitAction({
        type: 'navigation',
        componentId: currentState.currentFocusId,
        value: { direction: 'left' },
      });
      break;

    case KEYS.ARROW_RIGHT:
      emitAction({
        type: 'navigation',
        componentId: currentState.currentFocusId,
        value: { direction: 'right' },
      });
      break;

    default:
      logger.debug('Unknown escape sequence:', JSON.stringify(sequence));
  }
}

/**
 * Check if a character is printable
 */
function isPrintable(char: string): boolean {
  // Printable ASCII range: 32-126
  const code = char.charCodeAt(0);
  return code >= 32 && code <= 126 && char.length === 1;
}

/**
 * Emit a user action to the callback
 */
function emitAction(action: UserAction): void {
  logger.debug('Emitting action:', action);

  if (actionCallback) {
    actionCallback(action);
  }
}

/**
 * Wait for a single keypress (for synchronous input)
 * Returns a Promise that resolves when a key is pressed
 */
export function waitForKeypress(): Promise<string> {
  return new Promise((resolve) => {
    const handler = (data: Buffer) => {
      const key = data.toString('utf8');
      process.stdin.removeListener('data', handler);
      resolve(key);
    };

    process.stdin.once('data', handler);
  });
}
