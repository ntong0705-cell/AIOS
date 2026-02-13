/**
 * PA-TML Layout Engine
 *
 * Implements Fill/Hug semantics and AutoJustify algorithm for Physical-Atomic TML.
 * This engine calculates layout dimensions and positions for atomic TML components.
 */

import type { TMLNode, TMLTag } from './tags';
import { BORDER_CHARS, type BorderStyle } from '@/schemas/constants';

// ==========================================
// Layout Interfaces
// ==========================================

/**
 * Layout context passed down from parent to child
 * Contains available space for layout calculations
 */
export interface LayoutContext {
  /** Explicit width if set */
  width?: number;
  /** Explicit height if set */
  height?: number;
  /** Available width from parent */
  availableWidth: number;
  /** Available height from parent */
  availableHeight: number;
}

/**
 * @deprecated Use LayoutContext instead. This alias is kept for backward compatibility.
 */
export type LayoutConstraints = LayoutContext;

/**
 * Child layout result with position and dimensions
 */
export interface ChildLayout {
  /** X position relative to parent content area */
  x: number;
  /** Y position relative to parent content area */
  y: number;
  /** Calculated width */
  width: number;
  /** Calculated height */
  height: number;
}

/**
 * Layout sizing mode
 */
export type SizingMode = 'fill' | 'hug' | 'auto' | 'fixed';

/**
 * Child sizing information for layout calculation
 */
interface ChildSizingInfo {
  node: TMLNode;
  mode: SizingMode;
  fixedSize?: number;
  hugSize: number;
  fillWeight: number;
}

// ==========================================
// Token Resolvers
// ==========================================

/**
 * Resolve color semantic token to ANSI color name
 * Tokens: c-1 (primary), c-2 (success), c-3 (warning), c-4 (error), c-5 (muted)
 */
export function resolveColor(token: string | undefined): string | undefined {
  if (!token) return undefined;

  const colorMap: Record<string, string> = {
    'c-1': 'white',      // Primary
    'c-2': 'cyan',       // Success/Secondary
    'c-3': 'yellow',     // Warning
    'c-4': 'red',        // Error
    'c-5': 'gray',       // Muted
    'c-primary': 'white',
    'c-success': 'cyan',
    'c-warning': 'yellow',
    'c-error': 'red',
    'c-muted': 'gray',
  };

  return colorMap[token] || token;
}

/**
 * Resolve alignment semantic token
 * Tokens: align-s (start), align-c (center), align-e (end)
 * Short tokens: s, c, e
 */
export function resolveAlign(token: string | undefined): 'left' | 'center' | 'right' {
  if (!token) return 'left';

  const alignMap: Record<string, 'left' | 'center' | 'right'> = {
    's': 'left',
    'c': 'center',
    'e': 'right',
    'align-s': 'left',
    'align-c': 'center',
    'align-e': 'right',
    'start': 'left',
    'center': 'center',
    'end': 'right',
    'left': 'left',
    'right': 'right',
  };

  return alignMap[token] || 'left';
}

/**
 * Resolve border style semantic token
 * Tokens: b-s (single), b-d (double), b-r (round), b-n (none)
 */
export function resolveBorder(token: string | undefined): BorderStyle {
  if (!token) return 'none';

  const borderMap: Record<string, BorderStyle> = {
    'b-s': 'single',
    'b-d': 'double',
    'b-r': 'round',
    'b-n': 'none',
    'single': 'single',
    'double': 'double',
    'round': 'round',
    'none': 'none',
  };

  return borderMap[token] || 'none';
}

/**
 * Resolve direction semantic token
 * Tokens: dir-r (row), dir-c (column)
 */
export function resolveDirection(token: string | undefined): 'dir-r' | 'dir-c' {
  if (!token) return 'dir-c';

  const dirMap: Record<string, 'dir-r' | 'dir-c'> = {
    'dir-r': 'dir-r',
    'dir-c': 'dir-c',
    'row': 'dir-r',
    'col': 'dir-c',
    'column': 'dir-c',
  };

  return dirMap[token] || 'dir-c';
}

/**
 * Resolve font weight semantic token
 * Tokens: f-b (bold), f-n (normal)
 */
export function resolveFont(token: string | undefined): boolean {
  if (!token) return false;
  return token === 'f-b' || token === 'bold' || token === 'true';
}

// ==========================================
// Width Resolution
// ==========================================

/**
 * Child sizing information for layout calculation
 */
interface ChildSizingInfo {
  node: TMLNode;
  mode: SizingMode;
  fixedSize?: number;
  hugSize: number;
  fillWeight: number;
}

// ==========================================
// Width Resolution
// ==========================================

/**
 * Resolve width from TML token
 * @param token - Width token ('w-f', 'w-h', 'w-a', numeric string, or undefined)
 * @param availableWidth - Available width from parent
 * @param children - Child nodes (needed for hug calculation)
 * @returns Resolved width in characters
 */
export function resolveWidth(
  token: string | undefined,
  availableWidth: number,
  children?: TMLNode[]
): number {
  if (!token || token === 'w-a') {
    // Auto/undefined -> use available width
    return Math.max(0, availableWidth);
  }

  if (token === 'w-f') {
    // Fill -> fill available width
    return Math.max(0, availableWidth);
  }

  if (token === 'w-h') {
    // Hug -> calculate from children
    if (!children) return 0;
    return calculateHugWidthInternal(children, availableWidth);
  }

  // Numeric string -> parse as fixed width
  const parsed = parseInt(token, 10);
  if (!isNaN(parsed)) {
    return Math.max(0, Math.min(parsed, availableWidth));
  }

  // Unknown token, default to available
  return Math.max(0, availableWidth);
}

/**
 * Calculate hug width from children (content width) - internal helper
 */
function calculateHugWidthInternal(children: TMLNode[], availableWidth: number): number {
  let maxWidth = 0;

  for (const child of children) {
    if (child.type === 'text') {
      // For text, measure the longest line
      const lines = child.content.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) {
          maxWidth = Math.max(maxWidth, getStringDisplayWidth(trimmed));
        }
      }
    } else if (child.type === 'tag') {
      // For tags, recursively calculate based on their sizing mode
      const childWidth = getIntrinsicWidth(child.tag, availableWidth);
      maxWidth = Math.max(maxWidth, childWidth);
    }
  }

  return maxWidth;
}

/**
 * Get intrinsic width of a tag (for hug calculation)
 */
function getIntrinsicWidth(tag: TMLTag, availableWidth: number): number {
  const widthAttr = tag.attributes.width;

  if (widthAttr) {
    if (widthAttr === 'w-f') {
      // Fill in hug context -> use available
      return availableWidth;
    }
    if (widthAttr === 'w-h') {
      // Nested hug -> calculate from children
      return calculateHugWidthInternal(tag.children, availableWidth);
    }
    const parsed = parseInt(widthAttr, 10);
    if (!isNaN(parsed)) {
      return parsed;
    }
  }

  // Default: calculate from children
  return calculateHugWidthInternal(tag.children, availableWidth);
}

// ==========================================
// Height Resolution
// ==========================================

/**
 * Resolve height from TML token
 * @param token - Height token ('h-f', 'h-h', 'h-a', numeric string, or undefined)
 * @param availableHeight - Available height from parent
 * @param children - Child nodes (needed for hug calculation)
 * @returns Resolved height in characters
 */
export function resolveHeight(
  token: string | undefined,
  availableHeight: number,
  children?: TMLNode[]
): number {
  if (!token || token === 'h-a') {
    // Auto/undefined -> use available height
    return Math.max(0, availableHeight);
  }

  if (token === 'h-f') {
    // Fill -> fill available height
    return Math.max(0, availableHeight);
  }

  if (token === 'h-h') {
    // Hug -> calculate from children
    if (!children) return 0;
    return calculateHugHeightInternal(children, availableHeight);
  }

  // Numeric string -> parse as fixed height
  const parsed = parseInt(token, 10);
  if (!isNaN(parsed)) {
    return Math.max(0, Math.min(parsed, availableHeight));
  }

  // Unknown token, default to available
  return Math.max(0, availableHeight);
}

/**
 * Calculate hug height from children (content height) - internal helper
 */
function calculateHugHeightInternal(children: TMLNode[], availableHeight: number): number {
  let totalHeight = 0;
  let hasContent = false;

  for (const child of children) {
    if (child.type === 'text') {
      const trimmed = child.content.trim();
      if (trimmed) {
        const lines = trimmed.split('\n').length;
        totalHeight += lines;
        hasContent = true;
      }
    } else if (child.type === 'tag') {
      const childHeight = getIntrinsicHeight(child.tag, availableHeight - totalHeight);
      totalHeight += childHeight;
      hasContent = true;
    }
  }

  return hasContent ? Math.max(1, totalHeight) : 0;
}

/**
 * Get intrinsic height of a tag (for hug calculation)
 */
function getIntrinsicHeight(tag: TMLTag, availableHeight: number): number {
  const heightAttr = tag.attributes.height;

  if (heightAttr) {
    if (heightAttr === 'h-f') {
      // Fill in hug context -> use available
      return availableHeight;
    }
    if (heightAttr === 'h-h') {
      // Nested hug -> calculate from children
      return calculateHugHeightInternal(tag.children, availableHeight);
    }
    const parsed = parseInt(heightAttr, 10);
    if (!isNaN(parsed)) {
      return parsed;
    }
  }

  // Default: calculate from children
  return calculateHugHeightInternal(tag.children, availableHeight);
}

// ==========================================
// Gap and Padding Resolution
// ==========================================

/**
 * Gap token mapping
 * gap-0 -> 0
 * gap-1 -> 1
 * gap-2 -> 2
 * gap-3 -> 4
 */
const GAP_MAP: Record<string, number> = {
  'gap-0': 0,
  'gap-1': 1,
  'gap-2': 2,
  'gap-3': 4,
};

/**
 * Resolve gap from TML token
 * @param token - Gap token (e.g., 'gap-0', 'gap-1', etc.)
 * @returns Gap size in characters
 */
export function resolveGap(token: string | undefined): number {
  if (!token) return 0;
  return GAP_MAP[token] ?? 0;
}

/**
 * Padding token mapping
 * p-0 -> 0
 * p-1 -> 1
 * p-2 -> 2
 * p-3 -> 4
 */
const PADDING_MAP: Record<string, number> = {
  'p-0': 0,
  'p-1': 1,
  'p-2': 2,
  'p-3': 4,
};

/**
 * Resolve padding from TML token
 * @param token - Padding token (e.g., 'p-0', 'p-1', etc.)
 * @returns Padding size in characters
 */
export function resolvePadding(token: string | undefined): number {
  if (!token) return 0;
  return PADDING_MAP[token] ?? 0;
}

// ==========================================
// AutoJustify Algorithm
// ==========================================

/**
 * Calculate child sizes using AutoJustify algorithm
 *
 * Algorithm:
 * 1. First pass: Identify Fill vs Hug children, calculate Hug sizes
 * 2. Calculate remaining space after Hug children and gaps
 * 3. Second pass: Distribute remaining space equally among Fill children
 *
 * @param children - Child nodes to layout
 * @param totalWidth - Total available width for row layout
 * @param totalHeight - Total available height for column layout
 * @param direction - Layout direction ('dir-r' for row, 'dir-c' for column)
 * @param gap - Gap size between children
 * @returns Array of ChildLayout with positions and dimensions
 */
export function calculateChildSizes(
  children: TMLNode[],
  totalWidth: number,
  totalHeight: number,
  direction: 'dir-r' | 'dir-c',
  gap: number
): ChildLayout[] {
  // Validate input dimensions
  if (!isFinite(totalWidth) || !isFinite(totalHeight) || !isFinite(gap)) {
    throw new Error(
      `Invalid layout dimensions: width=${totalWidth}, height=${totalHeight}, gap=${gap}`
    );
  }
  if (totalWidth < 0 || totalHeight < 0 || gap < 0) {
    throw new Error(
      `Negative layout dimensions not allowed: width=${totalWidth}, height=${totalHeight}, gap=${gap}`
    );
  }

  // Filter out whitespace-only nodes
  const validChildren = children.filter(
    (c) => c.type === 'tag' || (c.type === 'text' && !/^\s*$/.test(c.content))
  );

  if (validChildren.length === 0) {
    return [];
  }

  if (direction === 'dir-r') {
    return allocateRowSpace(validChildren, totalWidth, totalHeight, gap);
  } else {
    return allocateColumnSpace(validChildren, totalWidth, totalHeight, gap);
  }
}

/**
 * Allocate space for children in a row layout
 */
function allocateRowSpace(
  children: TMLNode[],
  totalWidth: number,
  totalHeight: number,
  gap: number
): ChildLayout[] {
  const layouts: ChildLayout[] = [];
  const sizingInfo: ChildSizingInfo[] = [];

  // First pass: analyze each child
  let totalHugWidth = 0;
  let fillCount = 0;
  let fixedWidthTotal = 0;

  for (const child of children) {
    if (child.type === 'text') {
      // Text in row: measure its width
      const textWidth = measureTextWidth(child.content, totalWidth);
      sizingInfo.push({
        node: child,
        mode: 'hug',
        hugSize: textWidth,
        fillWeight: 0,
      });
      totalHugWidth += textWidth;
    } else {
      // Tag child
      const widthAttr = child.tag.attributes.width;
      const mode = getSizingMode(widthAttr);

      if (mode === 'fill' || widthAttr === 'w-f') {
        sizingInfo.push({
          node: child,
          mode: 'fill',
          hugSize: 0,
          fillWeight: 1,
        });
        fillCount++;
      } else if (mode === 'hug' || widthAttr === 'w-h') {
        const hugWidth = calculateHugWidth([child], totalWidth);
        sizingInfo.push({
          node: child,
          mode: 'hug',
          hugSize: hugWidth,
          fillWeight: 0,
        });
        totalHugWidth += hugWidth;
      } else if (mode === 'fixed') {
        const fixedWidth = parseInt(widthAttr!, 10);
        sizingInfo.push({
          node: child,
          mode: 'fixed',
          fixedSize: fixedWidth,
          hugSize: fixedWidth,
          fillWeight: 0,
        });
        fixedWidthTotal += fixedWidth;
      } else {
        // Auto/undefined - treat as hug
        const hugWidth = calculateHugWidth([child], totalWidth);
        sizingInfo.push({
          node: child,
          mode: 'hug',
          hugSize: hugWidth,
          fillWeight: 0,
        });
        totalHugWidth += hugWidth;
      }
    }
  }

  // Calculate remaining space for fill children
  const totalGap = Math.max(0, children.length - 1) * gap;
  const usedSpace = totalHugWidth + fixedWidthTotal + totalGap;
  const remainingSpace = Math.max(0, totalWidth - usedSpace);
  const fillWidth = fillCount > 0 ? Math.floor(remainingSpace / fillCount) : 0;
  const fillRemainder = fillCount > 0 ? remainingSpace % fillCount : 0;

  // Second pass: assign positions and sizes
  let currentX = 0;

  for (let i = 0; i < sizingInfo.length; i++) {
    const info = sizingInfo[i];
    let width: number;
    let height: number;

    if (info.mode === 'fill') {
      // Fill children get equal distribution of remaining space
      // First fill children get the remainder pixels
      width = fillWidth + (i < fillRemainder ? 1 : 0);
      height = totalHeight;
    } else if (info.mode === 'fixed') {
      width = info.fixedSize!;
      height = totalHeight;
    } else {
      // Hug children get only the space their content needs
      width = info.hugSize;
      height = totalHeight;
    }

    // Ensure we don't exceed bounds
    width = Math.max(0, Math.min(width, totalWidth - currentX));

    layouts.push({
      x: currentX,
      y: 0,
      width,
      height,
    });

    currentX += width + gap;
  }

  return layouts;
}

/**
 * Allocate space for children in a column layout
 */
function allocateColumnSpace(
  children: TMLNode[],
  totalWidth: number,
  totalHeight: number,
  gap: number
): ChildLayout[] {
  const layouts: ChildLayout[] = [];
  const sizingInfo: ChildSizingInfo[] = [];

  // First pass: analyze each child
  let totalHugHeight = 0;
  let fillCount = 0;
  let fixedHeightTotal = 0;

  for (const child of children) {
    if (child.type === 'text') {
      // Text in column: count lines
      const textHeight = measureTextHeight(child.content);
      sizingInfo.push({
        node: child,
        mode: 'hug',
        hugSize: textHeight,
        fillWeight: 0,
      });
      totalHugHeight += textHeight;
    } else {
      // Tag child
      const heightAttr = child.tag.attributes.height;
      const mode = getSizingMode(heightAttr);

      if (mode === 'fill' || heightAttr === 'h-f') {
        sizingInfo.push({
          node: child,
          mode: 'fill',
          hugSize: 0,
          fillWeight: 1,
        });
        fillCount++;
      } else if (mode === 'hug' || heightAttr === 'h-h') {
        const hugHeight = calculateHugHeight([child], totalHeight);
        sizingInfo.push({
          node: child,
          mode: 'hug',
          hugSize: hugHeight,
          fillWeight: 0,
        });
        totalHugHeight += hugHeight;
      } else if (mode === 'fixed') {
        const fixedHeight = parseInt(heightAttr!, 10);
        sizingInfo.push({
          node: child,
          mode: 'fixed',
          fixedSize: fixedHeight,
          hugSize: fixedHeight,
          fillWeight: 0,
        });
        fixedHeightTotal += fixedHeight;
      } else {
        // Auto/undefined - treat as hug
        const hugHeight = calculateHugHeight([child], totalHeight);
        sizingInfo.push({
          node: child,
          mode: 'hug',
          hugSize: hugHeight,
          fillWeight: 0,
        });
        totalHugHeight += hugHeight;
      }
    }
  }

  // Calculate remaining space for fill children
  const totalGap = Math.max(0, children.length - 1) * gap;
  const usedSpace = totalHugHeight + fixedHeightTotal + totalGap;
  const remainingSpace = Math.max(0, totalHeight - usedSpace);
  const fillHeight = fillCount > 0 ? Math.floor(remainingSpace / fillCount) : 0;
  const fillRemainder = fillCount > 0 ? remainingSpace % fillCount : 0;

  // Second pass: assign positions and sizes
  let currentY = 0;

  for (let i = 0; i < sizingInfo.length; i++) {
    const info = sizingInfo[i];
    let width: number;
    let height: number;

    if (info.mode === 'fill') {
      // Fill children get equal distribution of remaining space
      // First fill children get the remainder pixels
      height = fillHeight + (i < fillRemainder ? 1 : 0);
      width = totalWidth;
    } else if (info.mode === 'fixed') {
      height = info.fixedSize!;
      width = totalWidth;
    } else {
      // Hug children get only the space their content needs
      height = info.hugSize;
      width = totalWidth;
    }

    // Ensure we don't exceed bounds
    height = Math.max(0, Math.min(height, totalHeight - currentY));

    layouts.push({
      x: 0,
      y: currentY,
      width,
      height,
    });

    currentY += height + gap;
  }

  return layouts;
}

// ==========================================
// Helper Functions
// ==========================================

/**
 * Get sizing mode from attribute token
 */
function getSizingMode(token: string | undefined): SizingMode {
  if (!token) return 'auto';
  if (token === 'w-f' || token === 'h-f') return 'fill';
  if (token === 'w-h' || token === 'h-h') return 'hug';
  if (!isNaN(parseInt(token, 10))) return 'fixed';
  if (token === 'w-a' || token === 'h-a') return 'auto';
  return 'auto';
}

/**
 * Measure text width (longest line)
 */
function measureTextWidth(content: string, maxWidth: number): number {
  const lines = content.split('\n');
  let maxLineWidth = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed) {
      maxLineWidth = Math.max(maxLineWidth, getStringDisplayWidth(trimmed));
    }
  }

  return Math.min(maxLineWidth, maxWidth);
}

/**
 * Measure text height (number of non-empty lines)
 */
function measureTextHeight(content: string): number {
  const trimmed = content.trim();
  if (!trimmed) return 0;
  return trimmed.split('\n').length;
}

/**
 * Get string display width (accounting for wide characters)
 * Simple implementation - can be enhanced with CJK width detection
 */
function getStringDisplayWidth(str: string): number {
  let width = 0;
  for (const char of str) {
    // Basic wide character detection
    const code = char.codePointAt(0);
    if (code && (
      (code >= 0x1100 && code <= 0x115f) || // Hangul
      (code >= 0x2e80 && code <= 0x9fff) || // CJK
      (code >= 0xac00 && code <= 0xd7af) || // Hangul Syllables
      (code >= 0xf900 && code <= 0xfaff) || // CJK Compatibility
      (code >= 0xfe30 && code <= 0xfe6f) || // CJK Compatibility Forms
      (code >= 0xff00 && code <= 0xff60) || // Fullwidth Forms
      (code >= 0xffe0 && code <= 0xffe6) || // Fullwidth Symbols
      (code >= 0x1f300 && code <= 0x1f9ff)  // Emoji
    )) {
      width += 2;
    } else {
      width += 1;
    }
  }
  return width;
}

// ==========================================
// Public Hug Calculation Helpers
// ==========================================

/**
 * Calculate hug width for a set of children
 * This is the public API version that can be used by renderers
 */
export function calculateHugWidth(
  children: TMLNode[],
  availableWidth: number,
  gap: number = 0
): number {
  let maxWidth = 0;

  for (const child of children) {
    if (child.type === 'text') {
      const textWidth = measureTextWidth(child.content, availableWidth);
      maxWidth = Math.max(maxWidth, textWidth);
    } else if (child.type === 'tag') {
      const childWidth = getIntrinsicWidth(child.tag, availableWidth);
      maxWidth = Math.max(maxWidth, childWidth);
    }
  }

  return maxWidth;
}

/**
 * Calculate hug height for a set of children
 * This is the public API version that can be used by renderers
 */
export function calculateHugHeight(
  children: TMLNode[],
  availableHeight: number,
  gap: number = 0
): number {
  let totalHeight = 0;
  let validChildCount = 0;

  for (const child of children) {
    if (child.type === 'text') {
      const textHeight = measureTextHeight(child.content);
      if (textHeight > 0) {
        totalHeight += textHeight;
        validChildCount++;
      }
    } else if (child.type === 'tag') {
      const childHeight = getIntrinsicHeight(child.tag, availableHeight - totalHeight);
      totalHeight += childHeight;
      validChildCount++;
    }
  }

  // Add gaps between children
  if (validChildCount > 1 && gap > 0) {
    totalHeight += (validChildCount - 1) * gap;
  }

  return Math.max(0, totalHeight);
}

// ==========================================
// Layout Context Helpers
// ==========================================

/**
 * Create a layout context for a child element
 */
export function createChildLayoutContext(
  parentX: number,
  parentY: number,
  parentWidth: number,
  parentHeight: number,
  padding: number = 0
): LayoutConstraints {
  const contentWidth = Math.max(0, parentWidth - padding * 2);
  const contentHeight = Math.max(0, parentHeight - padding * 2);

  return {
    availableWidth: contentWidth,
    availableHeight: contentHeight,
  };
}

/**
 * Apply padding to layout dimensions
 */
export function applyPadding(
  width: number,
  height: number,
  padding: number
): { width: number; height: number } {
  return {
    width: Math.max(0, width - padding * 2),
    height: Math.max(0, height - padding * 2),
  };
}
