// Protocol exports - selectively exported for tree-shaking optimization

// Core types
export type {
  IVirtualNode,
  IBox,
  IText,
  IList,
  IInput,
  IUIState,
  SystemMode,
  ISession,
  IAgentAction,
  IRenderer,
  SystemLogEventType,
  SystemLogEvent,
  TelemetryMetrics,
  SystemLogSnapshot,
  StructuredReceipt,
  DryRunReport,
  ITraceContext,
} from './core';

export { isStructuredReceipt } from './core';

// Constants and border characters
export {
  TERMINAL,
  METABOLISM,
  TML_SYNTAX,
  TML_TAGS,
  BORDER_STYLES,
  BORDER_CHARS,
  ANSI_COLORS,
  ANSI_ESCAPE_CODES,
  ANSI_RESET,
  PERCEPTION,
  ACTION_TYPES,
  SYSTEM_MODES,
  ROOT_VIEWS,
  REF_FORMATS,
  REF_SYMBOLS,
  calculateVisualHeat,
  isHighDensity,
  calculatePixelDensity,
  validateDimensions,
} from './constants';

export type {
  TerminalDimensions,
  MetabolismConfig,
  TMLTagName,
  BorderStyle,
  AnsiColor,
  ActionType,
  RootView,
  RefFormat,
} from './constants';

// VDOM Zod schemas (legacy)
export {
  BoxPropsSchema,
  TextPropsSchema,
  ListPropsSchema,
  InputPropsSchema,
  TextNodeSchema,
  ListNodeSchema,
  InputNodeSchema,
  BoxNodeSchema,
  UIComponentSchema,
  UIStateSchema,
  SystemModeSchema,
  MetabolismSchema,
  UpdateUIActionSchema,
  SystemOpActionSchema,
  NavigateActionSchema,
  AgentActionSchema,
} from './vdom-schema';

export type {
  UIComponent,
  UIState,
  AgentAction,
} from './vdom-schema';

// Direct Channel JSON-RPC schemas
export {
  DirectChannelMethodSchema,
  DirectChannelRequestSchema,
  DirectChannelResponseSchema,
} from './direct-channel-schema';

export type {
  DirectChannelRequest,
  DirectChannelResponse,
} from './direct-channel-schema';

// TML types, guards, and constants
export {
  isTMLState,
  isTMLAction,
  TML_PROMPT_MINIMAL,
} from './tml';

export type {
  IVisualHeat,
  IMetabolicImpact,
  ITMLState,
  TMLMessageRole,
  TMLMessage,
  TMLPerceptionSnapshot,
  IRenderTMLAction,
  IExecSysAction,
  TMLAgentAction,
  TMLTag,
  ITMLBoxAttrs,
  ITMLStackAttrs,
  ITMLRefAttrs,
  ITMLTextAttrs,
  ITMLListAttrs,
  ITMLInputAttrs,
  ITMLParseResult,
  ITMLNode,
  ANSIFrameType,
  ANSIFrame,
} from './tml';

// Agent & kernel types
export type {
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
} from './agent';

// ==========================================
// New fine-grained module exports
// ==========================================

// Receipt types
export type { Receipt } from './receipt';

// Message types (additional exports)
export type { LLMMessage } from './message';

// Session types (additional exports)
export type { ISessionStore } from './session';

// Streaming types
export type {
  StreamEventType,
  BaseStreamEvent,
  StreamEvent,
  StreamFrame,
  StreamFrameType,
  StreamingInput,
  StreamingOptions,
} from './streaming';

// VFS types
export type {
  VFSNodeType,
  VFSPermission,
  VFSNode,
  VFSOperation,
  VFSRequest,
  VFSResponse,
  VFSHandler,
} from './vfs';

// Bridge types
export type {
  BridgeConfig,
  SendOptions,
  SendResult,
  NotificationType,
  NotificationEvent,
  NotificationCallback,
  SubscriptionHandle,
} from './bridge';

