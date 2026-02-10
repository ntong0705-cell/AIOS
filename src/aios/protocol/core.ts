/**
 * AIOS Core Protocol Definitions
 *
 * Re-export shim: All types now live in @/schemas/core
 * This file maintains backward compatibility during migration.
 */
export {
  isStructuredReceipt,
} from '@/schemas/core';

export type {
  UIComponentType,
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
