/**
 * AIOS Message Types
 *
 * Message type definitions for chat history and agent communication.
 * Extracted from agent.ts for finer-grained module boundaries.
 */

import type { ToolCall, ToolResult } from './agent';
import type { TMLMessage } from './tml';

// ==========================================
// Message Types for History
// ==========================================

/**
 * Base message interface
 */
export interface BaseMessage {
  /** Message role */
  role: 'system' | 'user' | 'assistant' | 'tool';
  /** Timestamp */
  timestamp: number;
}

/**
 * User message
 */
export interface UserMessage extends BaseMessage {
  role: 'user';
  content: string;
}

/**
 * Assistant message (thinking/response)
 */
export interface AssistantMessage extends BaseMessage {
  role: 'assistant';
  content: string;
  /** Tool calls made by the assistant */
  toolCalls?: ToolCall[];
}

/**
 * Tool result message
 */
export interface ToolMessage extends BaseMessage {
  role: 'tool';
  /** Name of the tool that was called */
  toolName: string;
  /** Result of the tool execution */
  result: ToolResult;
}

/**
 * System message
 */
export interface SystemMessage extends BaseMessage {
  role: 'system';
  content: string;
}

/** Union type for all message types */
export type Message = UserMessage | AssistantMessage | ToolMessage | SystemMessage;

/** Re-export TMLMessage for convenience */
export type { TMLMessage };

/** LLM-compatible message format (minimal subset) */
export type LLMMessage = Pick<BaseMessage, 'role'> & { content: string };
