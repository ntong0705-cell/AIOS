/**
 * TML (Terminal Markup Language) Module
 * Provides streaming TML parsing and ANSI buffer rendering for AIOS.
 */

// Core exports
export { AnsiBuffer, createBuffer, type AnsiStyle } from './ansi-buffer';
export { StreamingTMLParser, parseTML } from './parser';
export {
  // Tag handlers
  type TMLTag,
  type TMLNode,
  type RenderContext,
  BoxRenderer,
  StackRenderer,
  RefRenderer,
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
