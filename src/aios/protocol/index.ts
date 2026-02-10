// Protocol exports - re-export shim
// All types now live in @/schemas/
// This file maintains backward compatibility during migration.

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
} from '@/schemas/core';

export { isStructuredReceipt } from '@/schemas/core';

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
} from '@/schemas/constants';

export type {
  TerminalDimensions,
  MetabolismConfig,
  TMLTagName,
  BorderStyle,
  AnsiColor,
  ActionType,
  RootView,
  RefFormat,
} from '@/schemas/constants';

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
} from '@/schemas/vdom-schema';

export type {
  UIComponent,
  UIState,
  AgentAction,
} from '@/schemas/vdom-schema';

// Direct Channel JSON-RPC schemas
export {
  DirectChannelMethodSchema,
  DirectChannelRequestSchema,
  DirectChannelResponseSchema,
} from '@/schemas/direct-channel-schema';

export type {
  DirectChannelRequest,
  DirectChannelResponse,
} from '@/schemas/direct-channel-schema';

// TML types, guards, and constants
export {
  isTMLState,
  isTMLAction,
  TML_PROMPT_MINIMAL,
} from '@/schemas/tml';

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
} from '@/schemas/tml';
