/**
 * AIOS Kernel State
 * Enhanced LangGraph state interface with multi-step reasoning and tool context.
 */

import type { ScreenDefinition, UserAction } from '../protocol/schema';
import type { BaseMessage } from '@langchain/core/messages';
import { Annotation } from '@langchain/langgraph';

/**
 * Reasoning step for Chain of Thought tracking
 */
export interface ReasoningStep {
  /** Step identifier */
  id: string;
  /** Step type */
  type: 'intent' | 'plan' | 'action' | 'observation' | 'reflection';
  /** Step content */
  content: string;
  /** Timestamp */
  timestamp: number;
}

/**
 * Tool call record
 */
export interface ToolCall {
  /** Tool name */
  tool: string;
  /** Parameters passed */
  params: Record<string, unknown>;
  /** Execution result */
  result: unknown;
  /** Success status */
  success: boolean;
  /** Timestamp */
  timestamp: number;
}

/**
 * Enhanced AIOS State Interface
 * Supports complex multi-step reasoning and tool execution
 */
export interface AIOSState {
  /** Chat history */
  messages: BaseMessage[];
  /** Current screen ID */
  currentScreenId: string;
  /** Generated screen data */
  screenData: ScreenDefinition;
  /** Last user action */
  userLastAction: UserAction | null;
  /** Application context */
  context: Record<string, unknown>;
  /** Chain of Thought reasoning steps */
  reasoningSteps: ReasoningStep[];
  /** Tool call history */
  toolCalls: ToolCall[];
  /** Error state */
  error: ErrorState | null;
  /** Session metadata */
  session: SessionMetadata;
}

/**
 * Error state
 */
export interface ErrorState {
  /** Error code */
  code: string;
  /** Error message */
  message: string;
  /** Recoverable flag */
  recoverable: boolean;
  /** Retry count */
  retryCount: number;
}

/**
 * Session metadata
 */
export interface SessionMetadata {
  /** Session ID */
  id: string;
  /** Creation timestamp */
  createdAt: number;
  /** Last activity timestamp */
  lastActivity: number;
  /** Request count */
  requestCount: number;
}

/**
 * Default error screen when generation fails
 */
export const ERROR_SCREEN: ScreenDefinition = {
  screenId: 'error',
  layout: {
    type: 'box',
    props: {
      id: 'root',
      borderStyle: 'double',
      title: 'Error',
      direction: 'column',
      padding: 1,
      children: [
        {
          type: 'text',
          props: {
            id: 'error-title',
            content: 'System Error',
            color: 'red',
            bold: true,
            align: 'center',
          },
        },
        {
          type: 'divider',
          props: { id: 'div1' },
        },
        {
          type: 'text',
          props: {
            id: 'error-message',
            content: 'Failed to generate screen. Please try again.',
            align: 'center',
          },
        },
        {
          type: 'divider',
          props: { id: 'div2' },
        },
        {
          type: 'text',
          props: {
            id: 'help',
            content: 'Press any key to continue',
            color: 'gray',
            align: 'center',
          },
        },
      ],
    },
  },
  meta: {
    focusId: 'root',
    message: 'Error screen displayed due to generation failure',
  },
};

/**
 * Initial home screen
 */
export const INITIAL_SCREEN: ScreenDefinition = {
  screenId: 'home_menu',
  layout: {
    type: 'box',
    props: {
      id: 'root',
      borderStyle: 'round',
      title: 'AIOS v1.0',
      direction: 'column',
      padding: 1,
      children: [
        {
          type: 'text',
          props: {
            id: 'welcome',
            content: 'Welcome to AIOS',
            color: 'cyan',
            bold: true,
            align: 'center',
          },
        },
        {
          type: 'divider',
          props: { id: 'div1' },
        },
        {
          type: 'text',
          props: {
            id: 'loading',
            content: 'Initializing...',
            align: 'center',
          },
        },
      ],
    },
  },
  meta: {
    focusId: 'root',
    message: 'Initial screen - waiting for kernel',
  },
};

/**
 * Factory function for append reducers (arrays)
 */
function appendReducer<T>() {
  return (left: T[], right: T | T[]) => [
    ...left,
    ...(Array.isArray(right) ? right : [right]),
  ];
}

/**
 * Factory function for last-wins reducers (scalars)
 */
function lastWinsReducer<T>() {
  return (left: T, right: T) => right ?? left;
}

/**
 * Enhanced State Annotation for LangGraph
 * Defines state shape with proper reducers for complex updates
 */
export const StateAnnotation = Annotation.Root({
  // Chat history - appends new messages
  messages: Annotation<BaseMessage[]>({
    reducer: appendReducer<BaseMessage>(),
    default: () => [],
  }),

  // Current screen ID - last value wins
  currentScreenId: Annotation<string>({
    value: lastWinsReducer<string>(),
    default: () => 'home_menu',
  }),

  // Screen data - last value wins
  screenData: Annotation<ScreenDefinition>({
    value: lastWinsReducer<ScreenDefinition>(),
    default: () => INITIAL_SCREEN,
  }),

  // Last user action - last value wins
  userLastAction: Annotation<UserAction | null>({
    value: lastWinsReducer<UserAction | null>(),
    default: () => null,
  }),

  // Application context - shallow merge
  context: Annotation<Record<string, unknown>>({
    reducer: (
      left: Record<string, unknown>,
      right: Record<string, unknown>
    ) => ({ ...left, ...right }),
    default: () => ({}),
  }),

  // Reasoning steps - append
  reasoningSteps: Annotation<ReasoningStep[]>({
    reducer: appendReducer<ReasoningStep>(),
    default: () => [],
  }),

  // Tool calls - append
  toolCalls: Annotation<ToolCall[]>({
    reducer: appendReducer<ToolCall>(),
    default: () => [],
  }),

  // Error state - last value wins, can be cleared
  error: Annotation<ErrorState | null>({
    reducer: (_left: ErrorState | null, right: ErrorState | null) => right,
    default: () => null,
  }),

  // Session metadata - shallow merge
  session: Annotation<SessionMetadata>({
    reducer: (left: SessionMetadata, right: Partial<SessionMetadata>) => ({
      ...left,
      ...right,
    }),
    default: () => ({
      id: generateSessionId(),
      createdAt: Date.now(),
      lastActivity: Date.now(),
      requestCount: 0,
    }),
  }),
});

/**
 * Create initial state for the AIOS kernel
 */
export function createInitialState(): AIOSState {
  return {
    messages: [],
    currentScreenId: 'home_menu',
    screenData: INITIAL_SCREEN,
    userLastAction: null,
    context: {},
    reasoningSteps: [],
    toolCalls: [],
    error: null,
    session: {
      id: generateSessionId(),
      createdAt: Date.now(),
      lastActivity: Date.now(),
      requestCount: 0,
    },
  };
}

/**
 * Generate unique session ID
 */
function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Add reasoning step helper
 */
export function addReasoningStep(
  state: AIOSState,
  type: ReasoningStep['type'],
  content: string
): ReasoningStep {
  const step: ReasoningStep = {
    id: `step_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    type,
    content,
    timestamp: Date.now(),
  };
  state.reasoningSteps.push(step);
  return step;
}

/**
 * Record tool call helper
 */
export function recordToolCall(
  state: AIOSState,
  tool: string,
  params: Record<string, unknown>,
  result: unknown,
  success: boolean
): ToolCall {
  const call: ToolCall = {
    tool,
    params,
    result,
    success,
    timestamp: Date.now(),
  };
  state.toolCalls.push(call);
  return call;
}

/**
 * Set error state helper
 */
export function setError(
  state: AIOSState,
  code: string,
  message: string,
  recoverable = true
): ErrorState {
  const error: ErrorState = {
    code,
    message,
    recoverable,
    retryCount: (state.error?.retryCount ?? 0) + 1,
  };
  state.error = error;
  return error;
}

/**
 * Clear error state helper
 */
export function clearError(state: AIOSState): void {
  state.error = null;
}

/**
 * Update session activity helper
 */
export function updateSessionActivity(state: AIOSState): void {
  state.session.lastActivity = Date.now();
  state.session.requestCount++;
}
