/**
 * AIOS Renderer Module
 *
 * Provides deterministic, sandboxed rendering of Virtual DOM trees to ANSI strings.
 *
 * @example
 * ```typescript
 * import { createStandardRenderer } from './renderer';
 *
 * const renderer = createStandardRenderer();
 * const ansi = renderer.render({
 *   root: {
 *     type: 'box',
 *     props: { borderStyle: 'single', title: 'AIOS' },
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
  createRenderer,
  STANDARD_TERMINAL,
  MINI_TERMINAL,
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
  type BorderStyle,
} from './utils';

// Default export
export { AIOSRenderer as default } from './renderer';
