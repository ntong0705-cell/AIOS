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
  type TagRenderer,
  type RenderContext,
  BoxRenderer,
  StackRenderer,
  RefRenderer,
  getTagRenderer,
  registerTagRenderer,
  renderNodeTree,
} from './tags';

// Re-export border utilities for convenience
export { BORDER_CHARS, type BorderStyle, getBorderChars } from '../renderer/utils/border';
