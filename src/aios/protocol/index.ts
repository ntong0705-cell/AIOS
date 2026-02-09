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
  SystemMode as SystemModeType,
  ActionType,
  RootView,
  RefFormat,
} from './constants';

export * from './schema';
export * from './schemas';
export * from './tml';
