/**
 * AIOS Renderer Utilities Index
 * Re-exports all utility functions for backward compatibility.
 */

// Text utilities (pure functions, no Ink dependency)
export {
  getStringWidth,
  cropString,
  wrapText,
  truncateText,
  padToWidth,
} from './text';

// Border utilities
export {
  BORDER_CHARS,
  getBorderChars,
  createHorizontalBorder,
  createTitleBar,
  type BorderStyle,
} from './border';

// Layout utilities
export {
  calculateFlexLayout,
  type FlexLayoutResult,
} from './layout';

// Dimension utilities
export { cropToDimensions } from './dimensions';

// Compact mode utilities
export {
  getCompactSpacing,
  getCompactBorderStyle,
} from './compact';
