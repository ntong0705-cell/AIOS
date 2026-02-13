/**
 * TML (Terminal Markup Language) Module
 * Provides streaming TML parsing and ANSI buffer rendering for AIOS.
 */

// Core exports
export { AnsiBuffer, createBuffer, type AnsiStyle } from './ansi-buffer';
export { StreamingTMLParser, parseTML } from './parser';
export {
  // Tag handlers - PA-TML 3 atomic primitives
  type TMLTag,
  type TMLNode,
  type RenderContext,
  BoxRenderer,
  TextRenderer,
  SlotRenderer,
  getTagRenderer,
  registerTagRenderer,
  renderNodeTree,
} from './tags';

// Base renderer
export { BaseRenderer, type TagRenderer } from './base-renderer';

// Style renderers
export { ColorRenderer, EffectRenderer, registerStyleRenderers } from './style-renderers';

// Unified rendering pipeline
export { renderTML, renderTMLWithDimensions, renderTMLQuick, type RenderResult } from './pipeline';

// Re-export border utilities from protocol (single source of truth)
export { BORDER_CHARS, type BorderStyle } from '@/schemas/constants';

// Diagnostics sink (for kernel wiring)
export { getTMLDiagnostics, setTMLDiagnostics, type DiagnosticsSink } from './diagnostics-sink';

// PA-TML Layout Engine
export {
  resolveWidth,
  resolveHeight,
  resolveGap,
  resolvePadding,
  calculateChildSizes,
  calculateHugWidth,
  calculateHugHeight,
  createChildLayoutContext,
  applyPadding,
  type LayoutConstraints,
  type ChildLayout,
} from './layout-engine';

// PA-TML Causal Event System
export {
  createCausalEvent,
  resolveCoordinateToSlot,
  resolveCoordinatesToSlots,
  formatCausalFeedback,
  formatCausalEventLog,
  isValidCausalEvent,
  isValidCausalFeedback,
  CausalEventHistory,
  detectDoubleClick,
  isLongHover,
  type CausalEventType,
  type CausalEvent,
  type CausalFeedback,
} from './causal-events';

// PA-TML Backward Compatibility Layer
export {
  isLegacyTML,
  migrateLegacyTML,
  migrateList,
  migrateInput,
  migrateStack,
  migrateRef,
  extractAttr,
  extractAllAttrs,
  extractItems,
  parseLegacyTag,
  analyzeLegacyTML,
  migrateBatch,
  type MigrationResult,
} from './compat-layer';
