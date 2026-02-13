/**
 * AIOS Streaming Types
 *
 * Type definitions for streaming events.
 */

import type { ISession, IUIState } from '@/schemas/core';

/**
 * Event types for streaming agent responses.
 */
export type StreamEventType =
  | 'thinking'
  | 'llm_token'
  | 'tool_call'
  | 'tool_result'
  | 'ui_update'
  | 'final'
  | 'error';

/**
 * Base interface for all stream events.
 */
export interface BaseStreamEvent {
  type: StreamEventType;
  timestamp: number;
}

/**
 * Event emitted when the agent is thinking/planning.
 */
export interface ThinkingEvent extends BaseStreamEvent {
  type: 'thinking';
  thought: string;
  step: number;
  totalSteps: number;
}

/**
 * Event emitted for each token from the LLM.
 */
export interface LLMTokenEvent extends BaseStreamEvent {
  type: 'llm_token';
  token: string;
  accumulatedContent: string;
  /** Content for models that support explicit reasoning (like DeepSeek) */
  reasoning?: string;
  /** Whether this token is part of the conversational thought process */
  isThought?: boolean;
}

/**
 * Event emitted when a tool is called.
 */
export interface ToolCallEvent extends BaseStreamEvent {
  type: 'tool_call';
  toolName: string;
  parameters: Record<string, any>;
  toolCallId: string;
}

/**
 * Event emitted when a tool result is available.
 */
export interface ToolResultEvent extends BaseStreamEvent {
  type: 'tool_result';
  toolName: string;
  result: unknown;
  toolCallId: string;
}

/**
 * Event emitted when the UI is updated.
 */
export interface UIUpdateEvent extends BaseStreamEvent {
  type: 'ui_update';
  uiState: IUIState;
  rootNode: unknown;
}

/**
 * Event emitted when processing completes successfully.
 */
export interface FinalEvent extends BaseStreamEvent {
  type: 'final';
  session: ISession;
  success: true;
  finalContent: string;
  /** Debug payload: actual context pool sent to the model and raw model output */
  contextPool?: {
    requestMessages: Array<{
      role: string;
      content: unknown;
    }>;
    responseRaw: string;
    responseFrame?: {
      thought?: string;
      chat?: string;
      ui?: string;
      action?: Record<string, unknown>;
    };
    atomicTML?: string;
    subAgentPool?: Array<{
      name: string;
      requestMessages: Array<{ role: string; content: string }>;
      responseRaw: string;
      responseParsed?: any;
    }>;
  };
  /** Token usage statistics from the LLM provider */
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
    prompt_tokens_details?: {
      cached_tokens?: number;
    };
  };
}

/**
 * Event emitted when an error occurs.
 */
export interface ErrorEvent extends BaseStreamEvent {
  type: 'error';
  error: string;
  originalError?: Error;
  session?: ISession;
}

/**
 * Union type for all stream events.
 */
export type StreamEvent =
  | ThinkingEvent
  | LLMTokenEvent
  | ToolCallEvent
  | ToolResultEvent
  | UIUpdateEvent
  | FinalEvent
  | ErrorEvent;

/**
 * Input for streaming agent processing.
 */
export interface StreamingInput {
  message: string;
  session: ISession;
  context?: Record<string, any>;
  /** Whether this input is a Slot-based interaction (e.g., @click) */
  isInteraction?: boolean;
}

/**
 * Options for controlling streaming behavior.
 */
export interface StreamingOptions {
  emitTokens?: boolean;
  emitThinking?: boolean;
  emitToolCalls?: boolean;
  emitUIUpdates?: boolean;
  maxTokens?: number;
  maxCompletionTokens?: number;
  signal?: AbortSignal;
}

// ==========================================
// Stream Frame Types (for KernelBridge)
// ==========================================

/**
 * Frame type for ANSI stream output.
 */
export type StreamFrameType = 'thinking' | 'tool_call' | 'tool_result' | 'update' | 'final' | 'error';

/**
 * Frame containing ANSI output for streaming.
 */
export interface StreamFrame {
  /** ANSI string representation of the frame */
  ansi: string;
  /** Timestamp when frame was generated */
  timestamp: number;
  /** Frame type */
  type: StreamFrameType;
  /** Optional metadata */
  metadata?: {
    toolName?: string;
    step?: number;
    totalSteps?: number;
  };
}
