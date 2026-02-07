/**
 * AIOS Streaming Type Guards
 *
 * Type guard functions for stream events.
 */

import type {
  StreamEvent,
  ThinkingEvent,
  LLMTokenEvent,
  ToolCallEvent,
  ToolResultEvent,
  UIUpdateEvent,
  FinalEvent,
  ErrorEvent,
} from './types';

/**
 * Creates a type guard for a specific event type.
 */
function createTypeGuard<T extends StreamEvent>(type: T['type']) {
  return (event: StreamEvent): event is T => event.type === type;
}

/**
 * Type guard for ThinkingEvent.
 */
export const isThinkingEvent = createTypeGuard<ThinkingEvent>('thinking');

/**
 * Type guard for LLMTokenEvent.
 */
export const isLLMTokenEvent = createTypeGuard<LLMTokenEvent>('llm_token');

/**
 * Type guard for ToolCallEvent.
 */
export const isToolCallEvent = createTypeGuard<ToolCallEvent>('tool_call');

/**
 * Type guard for ToolResultEvent.
 */
export const isToolResultEvent = createTypeGuard<ToolResultEvent>('tool_result');

/**
 * Type guard for UIUpdateEvent.
 */
export const isUIUpdateEvent = createTypeGuard<UIUpdateEvent>('ui_update');

/**
 * Type guard for FinalEvent.
 */
export const isFinalEvent = createTypeGuard<FinalEvent>('final');

/**
 * Type guard for ErrorEvent.
 */
export const isErrorEvent = createTypeGuard<ErrorEvent>('error');
