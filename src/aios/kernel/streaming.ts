/**
 * AIOS Kernel Streaming Types
 *
 * Type definitions for streaming events from the AIOS agent.
 * Enables real-time UI updates during LLM processing and tool execution.
 */

import type { ISession, IVirtualNode, IUIState } from '../protocol/core';
import type { ToolResult } from './types';

// ==========================================
// Stream Event Types
// ==========================================

/**
 * Types of stream events that can be emitted during agent processing
 */
export type StreamEventType =
  | 'thinking'
  | 'llm_token'
  | 'tool_call'
  | 'tool_result'
  | 'ui_update'
  | 'final'
  | 'error';

// ==========================================
// Stream Event Interfaces
// ==========================================

/**
 * Base interface for all stream events
 */
export interface BaseStreamEvent {
  /** Event type discriminator */
  type: StreamEventType;
  /** Timestamp when the event was generated */
  timestamp: number;
}

/**
 * Emitted when the agent starts thinking/processing
 */
export interface ThinkingEvent extends BaseStreamEvent {
  type: 'thinking';
  /** The thought content or reasoning */
  thought: string;
  /** Current step in multi-step processing */
  step?: number;
  /** Total steps expected */
  totalSteps?: number;
}

/**
 * Emitted for each token from the LLM stream
 */
export interface LLMTokenEvent extends BaseStreamEvent {
  type: 'llm_token';
  /** The token content */
  token: string;
  /** Full accumulated content so far */
  accumulatedContent: string;
}

/**
 * Emitted when a tool is called
 */
export interface ToolCallEvent extends BaseStreamEvent {
  type: 'tool_call';
  /** Name of the tool being called */
  toolName: string;
  /** Parameters passed to the tool */
  parameters: Record<string, any>;
  /** Unique ID for this tool call */
  toolCallId: string;
}

/**
 * Emitted when a tool execution completes
 */
export interface ToolResultEvent extends BaseStreamEvent {
  type: 'tool_result';
  /** Name of the tool that was executed */
  toolName: string;
  /** Result of the tool execution */
  result: ToolResult;
  /** Unique ID for this tool call */
  toolCallId: string;
}

/**
 * Emitted when the UI state is updated
 */
export interface UIUpdateEvent extends BaseStreamEvent {
  type: 'ui_update';
  /** The updated UI state */
  uiState: IUIState;
  /** The virtual node that was updated */
  rootNode: IVirtualNode;
}

/**
 * Emitted when processing completes successfully
 */
export interface FinalEvent extends BaseStreamEvent {
  type: 'final';
  /** Final session state */
  session: ISession;
  /** Whether the processing was successful */
  success: boolean;
  /** Final accumulated content from the LLM */
  finalContent: string;
}

/**
 * Emitted when an error occurs during processing
 */
export interface ErrorEvent extends BaseStreamEvent {
  type: 'error';
  /** Error message */
  error: string;
  /** Original error if available */
  originalError?: Error;
  /** Partial session state if available */
  session?: ISession;
}

/**
 * Union type for all stream events
 */
export type StreamEvent =
  | ThinkingEvent
  | LLMTokenEvent
  | ToolCallEvent
  | ToolResultEvent
  | UIUpdateEvent
  | FinalEvent
  | ErrorEvent;

// ==========================================
// Streaming Input/Options
// ==========================================

/**
 * Input for streaming processing
 */
export interface StreamingInput {
  /** User message */
  message: string;
  /** Current session state */
  session: ISession;
  /** Optional system context */
  context?: Record<string, any>;
}

/**
 * Options for streaming processing
 */
export interface StreamingOptions {
  /** Whether to emit LLM tokens as they arrive */
  emitTokens?: boolean;
  /** Whether to emit thinking events */
  emitThinking?: boolean;
  /** Whether to emit tool call events */
  emitToolCalls?: boolean;
  /** Whether to emit UI update events */
  emitUIUpdates?: boolean;
  /** Maximum number of tokens to stream */
  maxTokens?: number;
  /** Abort signal for cancellation */
  signal?: AbortSignal;
}

// ==========================================
// Stream Frame Types (for KernelBridge)
// ==========================================

/**
 * Frame type for ANSI stream output
 */
export type StreamFrameType = 'thinking' | 'tool_call' | 'tool_result' | 'update' | 'final' | 'error';

/**
 * Frame containing ANSI output for streaming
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

// ==========================================
// Type Guards
// ==========================================

/**
 * Type guard for ThinkingEvent
 */
export function isThinkingEvent(event: StreamEvent): event is ThinkingEvent {
  return event.type === 'thinking';
}

/**
 * Type guard for LLMTokenEvent
 */
export function isLLMTokenEvent(event: StreamEvent): event is LLMTokenEvent {
  return event.type === 'llm_token';
}

/**
 * Type guard for ToolCallEvent
 */
export function isToolCallEvent(event: StreamEvent): event is ToolCallEvent {
  return event.type === 'tool_call';
}

/**
 * Type guard for ToolResultEvent
 */
export function isToolResultEvent(event: StreamEvent): event is ToolResultEvent {
  return event.type === 'tool_result';
}

/**
 * Type guard for UIUpdateEvent
 */
export function isUIUpdateEvent(event: StreamEvent): event is UIUpdateEvent {
  return event.type === 'ui_update';
}

/**
 * Type guard for FinalEvent
 */
export function isFinalEvent(event: StreamEvent): event is FinalEvent {
  return event.type === 'final';
}

/**
 * Type guard for ErrorEvent
 */
export function isErrorEvent(event: StreamEvent): event is ErrorEvent {
  return event.type === 'error';
}
