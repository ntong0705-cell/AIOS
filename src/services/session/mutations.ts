/**
 * AIOS Session Mutations
 *
 * Session state update functions (pure functions).
 */

import { produce } from 'immer';
import type { ISession, IVirtualNode, SystemMode } from '@/schemas/core';
import type { Message, UserMessage, AssistantMessage, ToolMessage } from '@/schemas/agent';
import { createLogger } from '@/lib/logger';

const logger = createLogger('session-mutations');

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
 * Updates session activity timestamp within an Immer draft.
 */
function updateActivity(draft: ISession, timestamp?: number): void {
  const now = timestamp ?? Date.now();
  draft.context.lastActivity = Math.max(now, (draft.context.lastActivity || 0) + 1);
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
  return produce(session, (draft) => {
    const now = Math.max(Date.now(), (draft.ui.lastUpdated || 0) + 1);
    draft.ui.root = root as any;
    if (focusedId !== undefined) {
      draft.ui.focusedId = focusedId;
    }
    draft.ui.lastUpdated = now;
    updateActivity(draft, now);
    
    logger.debug({ sessionId: draft.id, now }, 'UI updated');
  });
}

/**
 * Adds a message to the session history.
 */
export function addMessageToHistory(session: ISession, message: Message): ISession {
  return produce(session, (draft) => {
    draft.history.push(message as any);
    updateActivity(draft);
    
    logger.debug({ sessionId: draft.id, role: message.role }, 'Message added to history');
  });
}

/**
 * Increments the turn counter in session.
 */
export function incrementTurn(session: ISession): ISession {
  return produce(session, (draft) => {
    draft.turnCount = (draft.turnCount || 0) + 1;
    updateActivity(draft);
  });
}

// ==========================================
// Message Factories
// ==========================================

/**
 * Creates a user message.
 */
export function createUserMessage(content: string | Array<{ type: string; [key: string]: unknown }>): UserMessage {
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
  content: string | Array<{ type: string; [key: string]: unknown }>,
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
export function createToolMessage(
  toolName: string,
  result: unknown,
  toolCallId?: string
): ToolMessage {
  return {
    role: 'tool',
    toolName,
    result: result as any,
    toolCallId,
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
  return produce(session, (draft) => {
    const sanitizedUpdates = sanitizeContextUpdates(updates);
    Object.assign(draft.context, sanitizedUpdates);
    draft.context.lastActivity = Date.now();
    
    logger.debug({ sessionId: draft.id, keys: Object.keys(sanitizedUpdates) }, 'Context updated');
  });
}

/**
 * Updates the system mode.
 */
export function updateSystemMode(session: ISession, mode: SystemMode): ISession {
  return produce(session, (draft) => {
    draft.mode = mode as any;
    updateActivity(draft);
    
    logger.info({ sessionId: draft.id, mode: mode.type }, 'System mode changed');
  });
}
