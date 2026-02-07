/**
 * AIOS Protocol Module
 *
 * Single source of truth for all protocol types, constants, and schemas.
 * This module consolidates all protocol-level definitions to eliminate
 * type fragmentation and establish clear module boundaries.
 *
 * @example
 * ```typescript
 * import { TERMINAL, type ITMLState, UIStateSchema } from '@/aios/protocol';
 * ```
 */

// ==========================================
// Constants (Physical Constraints)
// ==========================================

export {
  /** Terminal dimensions: 30x20 characters (600 cells) */
  TERMINAL,
  /** Metabolism configuration for visual heat calculation */
  METABOLISM,
  /** TML syntax delimiters and markers */
  TML_SYNTAX,
  /** Valid TML tag names */
  TML_TAGS,
  /** Border style identifiers */
  BORDER_STYLES,
  /** Border characters for rendering */
  BORDER_CHARS,
  /** ANSI color names */
  ANSI_COLORS,
  /** Perception loop markers */
  PERCEPTION,
  /** Action type constants */
  ACTION_TYPES,
  /** System mode constants */
  SYSTEM_MODES,
  /** Root view identifiers */
  ROOT_VIEWS,
  /** Reference format types */
  REF_FORMATS,
  /** Reference index symbols */
  REF_SYMBOLS,
  // Utility functions
  calculateVisualHeat,
  isHighDensity,
  calculatePixelDensity,
  validateDimensions,
} from './constants';

// Re-export types from constants (excluding SystemMode which comes from core)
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

// ==========================================
// Legacy VDOM Types (core.ts)
// ==========================================

export type {
  /** Component type identifiers for VDOM */
  UIComponentType,
  /** Base virtual node interface */
  IVirtualNode,
  /** Box container component */
  IBox,
  /** Text content component */
  IText,
  /** List selection component */
  IList,
  /** Input field component */
  IInput,
  /** Root UI state container */
  IUIState,
  /** System operating mode */
  SystemMode,
  /** Core session interface */
  ISession,
  /** Agent action interface */
  IAgentAction,
  /** Renderer contract */
  IRenderer,
  /** Dry-run simulation report for TML validation */
  DryRunReport,
} from './core';

// ==========================================
// TML Types (tml.ts)
// ==========================================

export type {
  /** Calculated visual heat metrics */
  IVisualHeat,
  /** Metabolic impact data with energy costs and heat metrics */
  IMetabolicImpact,
  /** TML-based state container (replaces IUIState) */
  ITMLState,
  /** Message role types */
  TMLMessageRole,
  /** Conversation message */
  TMLMessage,
  /** Context injection wrapper */
  TMLPerceptionSnapshot,
  /** Render TML action */
  IRenderTMLAction,
  /** Execute system action */
  IExecSysAction,
  /** Union of all TML agent actions */
  TMLAgentAction,
  /** Valid TML tag names */
  TMLTag,
  /** Box tag attributes */
  ITMLBoxAttrs,
  /** Stack tag attributes */
  ITMLStackAttrs,
  /** Ref tag attributes */
  ITMLRefAttrs,
  /** Text tag attributes */
  ITMLTextAttrs,
  /** List tag attributes */
  ITMLListAttrs,
  /** Input tag attributes */
  ITMLInputAttrs,
  /** TML parse result */
  ITMLParseResult,
  /** TML AST node */
  ITMLNode,
  /** ANSI frame type for streaming */
  ANSIFrameType,
  /** Streaming frame data */
  ANSIFrame,
} from './tml';

// Runtime type guards
export { isTMLState, isTMLAction } from './tml';

// ==========================================
// Zod Schemas (schema.ts)
// ==========================================

export {
  /** Box component props schema */
  BoxPropsSchema,
  /** Text component props schema */
  TextPropsSchema,
  /** List component props schema */
  ListPropsSchema,
  /** Input component props schema */
  InputPropsSchema,
  /** Text node schema */
  TextNodeSchema,
  /** List node schema */
  ListNodeSchema,
  /** Input node schema */
  InputNodeSchema,
  /** Box node schema */
  BoxNodeSchema,
  /** UI component union schema */
  UIComponentSchema,
  /** UI state schema */
  UIStateSchema,
  /** System mode schema */
  SystemModeSchema,
  /** Metabolism schema */
  MetabolismSchema,
  /** Update UI action schema */
  UpdateUIActionSchema,
  /** System operation action schema */
  SystemOpActionSchema,
  /** Navigate action schema */
  NavigateActionSchema,
  /** Agent action union schema */
  AgentActionSchema,
  // Inferred types
  type UIComponent,
  type UIState,
  type AgentAction,
} from './schema';
