/**
 * AIOS Session Mutations
 *
 * Session state update functions (pure functions).
 */

import type { ISession, IVirtualNode, SystemMode } from '../../protocol/core';
import type { Message, UserMessage, AssistantMessage, ToolMessage } from '../types';

// ==========================================
// Security Utilities
// ==========================================

/**
 * Sanitizes context updates to prevent prototype pollution.
 * Removes dangerous keys like __proto__, constructor, prototype.
 * @param updates - The updates object to sanitize
 * @returns Sanitized updates object
 */
export function sanitizeContextUpdates(updates: Record<string, any>): Record<string, any> {
  const dangerousKeys = ['__proto__', 'constructor', 'prototype'];
  const sanitized: Record<string, any> = {};

  for (const [key, value] of Object.entries(updates)) {
    if (!dangerousKeys.includes(key)) {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

// ==========================================
// Activity Update Helper
// ==========================================

/**
 * Helper to update session with new lastActivity timestamp.
 * Ensures monotonic timestamps (never decreases).
 */
function withUpdatedActivity(session: ISession, timestamp?: number): ISession['context'] {
  const now = timestamp ?? Date.now();
  return {
    ...session.context,
    lastActivity: Math.max(now, session.context.lastActivity + 1),
  };
}

// ==========================================
// Session State Updates
// ==========================================

/**
 * Updates the UI state of a session.
 */
export function updateSessionUI(
  session: ISession,
  root: IVirtualNode,
  focusedId?: string
): ISession {
  const now = Math.max(Date.now(), session.ui.lastUpdated + 1);
  return {
    ...session,
    ui: {
      root,
      focusedId: focusedId ?? session.ui.focusedId,
      theme: session.ui.theme,
      lastUpdated: now,
    },
    context: withUpdatedActivity(session, now),
  };
}

/**
 * Adds a message to the session history.
 */
export function addMessageToHistory(session: ISession, message: Message): ISession {
  return {
    ...session,
    history: [...session.history, message],
    context: withUpdatedActivity(session),
  };
}

/**
 * Increments the turn counter in session.
 */
export function incrementTurn(session: ISession): ISession {
  return {
    ...session,
    turnCount: session.turnCount + 1,
    context: withUpdatedActivity(session),
  };
}

// ==========================================
// Message Factories
// ==========================================

/**
 * Creates a user message.
 */
export function createUserMessage(content: string): UserMessage {
  return {
    role: 'user',
    content,
    timestamp: Date.now(),
  };
}

/**
 * Creates an assistant message.
 */
export function createAssistantMessage(
  content: string,
  toolCalls?: Array<{ name: string; parameters: Record<string, any> }>
): AssistantMessage {
  return {
    role: 'assistant',
    content,
    timestamp: Date.now(),
    toolCalls,
  };
}

/**
 * Creates a tool result message.
 */
export function createToolMessage(toolName: string, result: unknown): ToolMessage {
  return {
    role: 'tool',
    toolName,
    result: result as any,
    timestamp: Date.now(),
  };
}

// ==========================================
// Context Updates
// ==========================================

/**
 * Updates context values in a session.
 * Sanitizes updates to prevent prototype pollution attacks.
 */
export function updateSessionContext(
  session: ISession,
  updates: Record<string, any>
): ISession {
  // Sanitize updates to prevent prototype pollution
  const sanitizedUpdates = sanitizeContextUpdates(updates);

  return {
    ...session,
    context: {
      ...session.context,
      ...sanitizedUpdates,
      lastActivity: Date.now(),
    },
  };
}

/**
 * Updates the system mode.
 */
export function updateSystemMode(session: ISession, mode: SystemMode): ISession {
  return {
    ...session,
    mode,
    context: withUpdatedActivity(session),
  };
}
