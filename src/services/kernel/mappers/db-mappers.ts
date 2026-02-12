/**
 * AIOS Database Mappers
 *
 * Shared database conversion functions for session and message mapping.
 * Used by both InMemorySessionStore and DrizzleSessionStore.
 */

import { v4 as uuidv4 } from 'uuid';
import type { ISession, IUIState, SystemMode } from '@/schemas/core';
import type { Message, UserMessage, AssistantMessage, ToolMessage, SystemMessage } from '@/schemas/agent';
import type { Session, Message as DBMessage } from '@/db/schema';
import { createDefaultUIState } from '@/services/session/factory';
import { safeJsonParse as safeJsonParseBase } from '@/lib/utils';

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
  return safeJsonParseBase<T>(jsonString) ?? fallback;
}

const CONTENT_JSON_PREFIX = '__aios_json__:';
const TOOL_CALL_ID_PREFIX = '__tool_call_id__:';

function serializeMessageContent(content: unknown): string {
  if (Array.isArray(content)) {
    return `${CONTENT_JSON_PREFIX}${JSON.stringify(content)}`;
  }
  return typeof content === 'string' ? content : '';
}

function deserializeMessageContent(content: string): string | Array<{ type: string; [key: string]: unknown }> {
  if (content.startsWith(CONTENT_JSON_PREFIX)) {
    return safeJsonParse(content.slice(CONTENT_JSON_PREFIX.length), []);
  }
  return content;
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
  const content = 'content' in message ? serializeMessageContent(message.content) : '';
  const toolCallId = message.role === 'tool' && 'toolCallId' in message
    ? message.toolCallId
    : undefined;

  return {
    id: `msg_${uuidv4().replace(/-/g, '').slice(0, 16)}`,
    sessionId,
    role: message.role,
    content: toolCallId ? `${TOOL_CALL_ID_PREFIX}${toolCallId}` : (content ?? ''),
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
  (dbMessage: DBMessage, base: { role: 'user' | 'assistant' | 'tool' | 'system' | 'developer'; timestamp: number }) => Message
> = {
  user: (dbMessage, base) => ({
    ...base,
    role: 'user',
    content: deserializeMessageContent(dbMessage.content),
  } as UserMessage),

  assistant: (dbMessage, base) => ({
    ...base,
    role: 'assistant',
    content: deserializeMessageContent(dbMessage.content),
    toolCalls: safeJsonParse(dbMessage.toolCalls, undefined),
  } as AssistantMessage),

  tool: (dbMessage, base) => ({
    ...base,
    role: 'tool',
    toolName: dbMessage.toolName ?? 'unknown',
    toolCallId: dbMessage.content.startsWith(TOOL_CALL_ID_PREFIX)
      ? dbMessage.content.slice(TOOL_CALL_ID_PREFIX.length)
      : undefined,
    result: safeJsonParse(dbMessage.toolResult, { success: false, error: 'No result' }),
  }) as ToolMessage,

  system: (dbMessage, base) => ({
    ...base,
    role: 'system',
    content: deserializeMessageContent(dbMessage.content),
  } as SystemMessage),

  developer: (dbMessage, base) => ({
    ...base,
    role: 'developer',
    content: deserializeMessageContent(dbMessage.content),
  } as Message),
};

/**
 * Converts a database message record to a Message.
 */
export function dbToMessage(dbMessage: DBMessage): Message {
  const base = {
    role: dbMessage.role as 'user' | 'assistant' | 'tool' | 'system' | 'developer',
    timestamp: dbMessage.timestamp.getTime(),
  };

  const factory = messageFactories[dbMessage.role] ?? messageFactories.user;
  return factory(dbMessage, base);
}
