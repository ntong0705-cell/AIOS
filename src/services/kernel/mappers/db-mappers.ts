/**
 * AIOS Database Mappers
 *
 * Shared database conversion functions for session and message mapping.
 * Used by both InMemorySessionStore and DrizzleSessionStore.
 */

import { v4 as uuidv4 } from 'uuid';
import type { ISession, IUIState, SystemMode } from '@/schemas/core';
import type { Message, UserMessage, AssistantMessage, ToolMessage } from '@/schemas/agent';
import type { Session, Message as DBMessage } from '@/db/schema';
import { createDefaultUIState } from '@/services/session/factory';

// ==========================================
// Safe JSON Parsing Utilities
// ==========================================

/**
 * Safely parses JSON with a fallback value.
 * @param jsonString - The JSON string to parse
 * @param fallback - The fallback value if parsing fails
 * @returns The parsed value or fallback
 */
export function safeJsonParse<T>(jsonString: string | null | undefined, fallback: T): T {
  if (!jsonString) return fallback;
  try {
    return JSON.parse(jsonString) as T;
  } catch {
    return fallback;
  }
}

// ==========================================
// Session Mappers
// ==========================================

/**
 * Converts an ISession to a database session record.
 */
export function sessionToDB(session: ISession): Session {
  return {
    id: session.id,
    mode: JSON.stringify(session.mode),
    energy: session.metabolism?.energy ?? 100,
    heat: session.metabolism?.heat ?? 0,
    load: session.metabolism?.load ?? 0,
    uiState: JSON.stringify(session.ui),
    context: JSON.stringify(session.context),
    turnCount: session.turnCount,
    createdAt: new Date(session.context?.createdAt ?? Date.now()),
    updatedAt: new Date(),
  };
}

/**
 * Converts a database session record to an ISession.
 */
export function dbToSession(dbSession: Session, history: Message[] = []): ISession {
  return {
    id: dbSession.id,
    mode: safeJsonParse<SystemMode>(dbSession.mode, { type: 'BOOT' }),
    metabolism: {
      energy: dbSession.energy,
      heat: dbSession.heat,
      load: dbSession.load,
    },
    ui: safeJsonParse<IUIState>(dbSession.uiState, createDefaultUIState()),
    history,
    context: safeJsonParse<Record<string, any>>(dbSession.context, {}),
    turnCount: dbSession.turnCount,
  };
}

// ==========================================
// Message Mappers
// ==========================================

/**
 * Converts a Message to a database message record.
 */
export function messageToDB(message: Message, sessionId: string, sequence: number): DBMessage {
  const content = 'content' in message ? message.content : '';

  return {
    id: `msg_${uuidv4().replace(/-/g, '').slice(0, 16)}`,
    sessionId,
    role: message.role,
    content: content ?? '',
    toolCalls: message.role === 'assistant' && 'toolCalls' in message
      ? JSON.stringify(message.toolCalls)
      : null,
    toolName: message.role === 'tool' && 'toolName' in message
      ? message.toolName
      : null,
    toolResult: message.role === 'tool' && 'result' in message
      ? JSON.stringify(message.result)
      : null,
    timestamp: new Date(message.timestamp),
    sequence,
  };
}

// Message factory functions by role
const messageFactories: Record<
  string,
  (dbMessage: DBMessage, base: { role: 'user' | 'assistant' | 'tool' | 'system'; timestamp: number }) => Message
> = {
  user: (dbMessage, base) => ({
    ...base,
    role: 'user',
    content: dbMessage.content,
  } as UserMessage),

  assistant: (dbMessage, base) => ({
    ...base,
    role: 'assistant',
    content: dbMessage.content,
    toolCalls: safeJsonParse(dbMessage.toolCalls, undefined),
  } as AssistantMessage),

  tool: (dbMessage, base) => ({
    ...base,
    role: 'tool',
    toolName: dbMessage.toolName ?? 'unknown',
    result: safeJsonParse(dbMessage.toolResult, { success: false, error: 'No result' }),
  }) as ToolMessage,

  system: (dbMessage, base) => ({
    ...base,
    role: 'system',
    content: dbMessage.content,
  } as Message),
};

/**
 * Converts a database message record to a Message.
 */
export function dbToMessage(dbMessage: DBMessage): Message {
  const base = {
    role: dbMessage.role as 'user' | 'assistant' | 'tool' | 'system',
    timestamp: dbMessage.timestamp.getTime(),
  };

  const factory = messageFactories[dbMessage.role] ?? messageFactories.user;
  return factory(dbMessage, base);
}
