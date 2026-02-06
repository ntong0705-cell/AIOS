/**
 * AIOS Renderer Module
 *
 * Provides deterministic, sandboxed rendering of Virtual DOM trees to ANSI strings.
 * Implements the AIOS 1.0 Protocol with 30x20 minimal terminal support.
 *
 * @example
 * ```typescript
 * import { createMinimalRenderer } from './renderer';
 *
 * const renderer = createMinimalRenderer();
 * const ansi = renderer.render({
 *   root: {
 *     type: 'box',
 *     props: { borderStyle: 'classic', title: 'AIOS' },
 *     children: [
 *       { type: 'text', props: { content: 'Hello, World!' } }
 *     ]
 *   },
 *   lastUpdated: Date.now()
 * });
 *
 * console.log(ansi);
 * ```
 */

// Main renderer
export {
  AIOSRenderer,
  createStandardRenderer,
  createMiniRenderer,
  createMinimalRenderer,
  createRenderer,
  STANDARD_TERMINAL,
  MINI_TERMINAL,
  MINIMAL_TERMINAL,
  type RendererConfig,
} from './renderer';

// Components
export { BoxComponent, type BoxComponentProps } from './box';
export { TextComponent, type TextComponentProps } from './text';
export { ListComponent, type ListComponentProps } from './list';
export { InputComponent, type InputComponentProps } from './input';

// Utilities
export {
  BORDER_CHARS,
  getStringWidth,
  cropString,
  wrapText,
  truncateText,
  padToWidth,
  cropToDimensions,
  getBorderChars,
  createHorizontalBorder,
  createTitleBar,
  calculateFlexLayout,
  RefIndexer,
  Spinner,
  ProgressBar,
  GlitchOverlay,
  Typewriter,
  getCompactSpacing,
  getCompactBorderStyle,
  calculateCompactContentDimensions,
  type BorderStyle,
  type FlexLayoutResult,
} from './utils';

// Default export
export { AIOSRenderer as default } from './renderer';
