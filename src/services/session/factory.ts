/**
 * AIOS Session Factory
 *
 * Session creation and factory functions.
 */

import { v4 as uuidv4 } from 'uuid';
import type { ISession, IUIState, SystemMode } from '@/schemas/core';
import type { SessionOptions } from '@/schemas/agent';

// ==========================================
// Session ID Validation
// ==========================================

/**
 * Regex pattern for valid session IDs.
 * Format: sess_[16 hex characters]
 */
export const SESSION_ID_PATTERN = /^sess_[a-f0-9]{16}$/;

/**
 * Validates a session ID format to prevent SQL injection.
 * @param id - The session ID to validate
 * @returns true if valid, false otherwise
 */
export function isValidSessionId(id: string): boolean {
  return SESSION_ID_PATTERN.test(id);
}

// ==========================================
// Default UI State
// ==========================================

/**
 * Creates a default welcome screen UI state.
 */
export function createDefaultUIState(): IUIState {
  const now = Date.now();
  return {
    root: {
      type: 'box',
      id: 'welcome-screen',
      props: {
        borderStyle: 'double',
        borderColor: 'green',
        title: ' AIOS Terminal ',
        flexDirection: 'column',
        padding: 1,
      },
      children: [
        {
          type: 'text',
          id: 'welcome-title',
          props: {
            content: 'Welcome to AIOS',
            color: 'green',
            bold: true,
          },
        },
        {
          type: 'text',
          id: 'welcome-subtitle',
          props: {
            content: 'Type a command to begin...',
            color: 'gray',
          },
        },
      ],
    },
    focusedId: 'welcome-screen',
    theme: 'dark',
    lastUpdated: now,
  };
}

// ==========================================
// Default Values
// ==========================================

/**
 * Default metabolism state.
 */
export function createDefaultMetabolism() {
  return {
    energy: 100,  // 0-100, Token budget / metabolism
    heat: 0,      // Reasoning density
    load: 0,      // Context/VDOM complexity
  };
}

/**
 * Default system mode.
 */
export function createDefaultSystemMode(): SystemMode {
  return { type: 'BOOT' };
}

// ==========================================
// Session Factory
// ==========================================

/**
 * Creates a new session with unique ID and initial state.
 */
export function createSession(options: SessionOptions = {}): ISession {
  const id = options.id ?? generateSessionId();
  const now = Date.now();

  return {
    id,
    mode: options.mode ?? createDefaultSystemMode(),
    metabolism: options.metabolism ?? createDefaultMetabolism(),
    ui: options.initialUI ?? createDefaultUIState(),
    history: [],
    context: options.context ?? {},
    turnCount: 0,
  };
}

/**
 * Generates a unique session ID.
 */
export function generateSessionId(): string {
  return `sess_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
}

/**
 * Increments the turn count for a session.
 * Used during streaming to track interaction turns.
 */
export function incrementTurn(session: ISession): ISession {
  return {
    ...session,
    turnCount: session.turnCount + 1,
  };
}
