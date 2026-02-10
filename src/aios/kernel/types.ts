/**
 * AIOS Kernel Types
 *
 * Re-export shim: All types now live in @/schemas/agent
 * This file maintains backward compatibility during migration.
 */
export type {
  ISession,
  IUIState,
  IAgentAction,
  IVirtualNode,
  UIComponentType,
  AgentAction,
  UIComponent,
  AgentConfig,
  ReActState,
  AgentInput,
  AgentOutput,
  ToolDefinition,
  ToolResult,
  ToolCall,
  SessionOptions,
  BaseMessage,
  UserMessage,
  AssistantMessage,
  ToolMessage,
  SystemMessage,
  Message,
  KernelEvents,
  EventHandler,
} from '@/schemas/agent';

// ==========================================
// Session Store (re-export from stores/base)
// ==========================================

export type { ISessionStore } from './stores/base';
