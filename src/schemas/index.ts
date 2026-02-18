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
  SEMANTIC_TOKENS,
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
  // PA-TML Semantic Token Types
  SemanticWidth,
  SemanticHeight,
  SemanticDir,
  SemanticAlign,
  SemanticColor,
  SemanticGap,
  SemanticPadding,
  SemanticToken,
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
} from './validation/tml';

export type {
  UIComponent,
  UIState,
  AgentAction,
} from './validation/tml';

// Direct Channel JSON-RPC schemas
export {
  DirectChannelMethodSchema,
  DirectChannelRequestSchema,
  DirectChannelResponseSchema,
} from './validation/direct-channel';

export type {
  DirectChannelRequest,
  DirectChannelResponse,
} from './validation/direct-channel';

// TML types, guards, and constants
export {
  isTMLState,
  isTMLAction,
  isBoxNode,
  isTextNode,
  isSlotNode,
  isLeafNode,
  resolveWidthToken,
  resolveHeightToken,
  resolveDirToken,
  resolveAlignToken,
  resolveColorToken,
  resolveGapToken,
  resolvePaddingToken,
  resolveSemanticTokens,
  TML_PROMPT_MINIMAL,
} from './tml';

export type {
  IVisualHeat,
  IMetabolicImpact,
  ITMLState,
  TMLMessageRole,
  TMLMessage,
  IRenderTMLAction,
  IExecSysAction,
  TMLAgentAction,
  ANSIFrame,
  // PA-TML atomic types
  TMLNodeType,
  ITMLNodeBase,
  ITMLBoxNode,
  ITMLTextNode,
  ITMLSlotNode,
  ITMLNode,
  ITMLDocument,
  ITMLNodeLegacy,
  // PA-TML layout types
  ResolvedSemanticTokens,
  LayoutConstraints,
  ChildLayout,
} from './tml';

// Agent & kernel types
export type {
  AgentConfig,
  AgentInput,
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
} from './agent';

// ==========================================
// New fine-grained module exports
// ==========================================

// Receipt types
export type { Receipt } from './receipt';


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

