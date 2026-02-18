/**
 * PA-TML Layout Engine
 *
 * Implements Fill/Hug semantics and AutoJustify algorithm for Physical-Atomic TML.
 * This engine calculates layout dimensions and positions for atomic TML components.
 */

import type { TMLNode, TMLTag } from './tags';
import { BORDER_CHARS, type BorderStyle } from '@/schemas/constants';
import { createResolver } from '@/lib/utils';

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
export const resolveColor = createResolver<string | undefined>(undefined, {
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
});

/**
 * Resolve alignment semantic token
 * Tokens: align-s (start), align-c (center), align-e (end)
 * Short tokens: s, c, e
 */
export const resolveAlign = createResolver<'left' | 'center' | 'right'>('left', {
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
});

/**
 * Resolve border style semantic token
 * Tokens: b-s (single), b-d (double), b-r (round), b-n (none)
 */
export const resolveBorder = createResolver<BorderStyle>('none', {
  'b-s': 'single',
  'b-d': 'double',
  'b-r': 'round',
  'b-n': 'none',
  'single': 'single',
  'double': 'double',
  'round': 'round',
  'none': 'none',
});

/**
 * Resolve direction semantic token
 * Tokens: dir-r (row), dir-c (column)
 */
export const resolveDirection = createResolver<'dir-r' | 'dir-c'>('dir-c', {
  'dir-r': 'dir-r',
  'dir-c': 'dir-c',
  'row': 'dir-r',
  'col': 'dir-c',
  'column': 'dir-c',
});

/**
 * Resolve font weight semantic token
 * Tokens: f-b (bold), f-n (normal)
 */
export const resolveFont = (token: string | undefined): boolean =>
  token === 'f-b' || token === 'bold' || token === 'true';

// ==========================================
// Helper Functions (for Dimension Resolution)
// ==========================================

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
// Dimension Resolution
// ==========================================

type DimensionAxis = 'width' | 'height';

interface DimensionConfig {
  autoToken: string;
  fillToken: string;
  hugToken: string;
  measureText: (content: string, available: number) => number;
  combine: (current: number, value: number) => number;
  initial: number;
  minResult: number;
  requireContent?: boolean;
}

const WIDTH_CONFIG: DimensionConfig = {
  autoToken: 'w-a',
  fillToken: 'w-f',
  hugToken: 'w-h',
  measureText: (content, available) => {
    const lines = content.split('\n');
    let maxWidth = 0;
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed) {
        maxWidth = Math.max(maxWidth, getStringDisplayWidth(trimmed));
      }
    }
    return Math.min(maxWidth, available);
  },
  combine: Math.max,
  initial: 0,
  minResult: 0,
};

const HEIGHT_CONFIG: DimensionConfig = {
  autoToken: 'h-a',
  fillToken: 'h-f',
  hugToken: 'h-h',
  measureText: (content) => {
    const trimmed = content.trim();
    return trimmed ? trimmed.split('\n').length : 0;
  },
  combine: (a, b) => a + b,
  initial: 0,
  minResult: 1,
  requireContent: true,
};

/**
 * Resolve dimension from TML token (parameterized for width/height)
 */
function resolveDimension(
  token: string | undefined,
  available: number,
  children: TMLNode[] | undefined,
  config: DimensionConfig,
  hugCalculator: (children: TMLNode[], available: number) => number
): number {
  if (!token || token === config.autoToken) {
    return Math.max(0, available);
  }
  if (token === config.fillToken) {
    return Math.max(0, available);
  }
  if (token === config.hugToken) {
    if (!children) return 0;
    return hugCalculator(children, available);
  }
  const parsed = parseInt(token, 10);
  if (!isNaN(parsed)) {
    return Math.max(0, Math.min(parsed, available));
  }
  return Math.max(0, available);
}

/**
 * Calculate hug dimension from children (parameterized for width/height)
 */
function calculateHugDimensionInternal(
  children: TMLNode[],
  available: number,
  config: DimensionConfig,
  getIntrinsic: (tag: TMLTag, available: number) => number
): number {
  let result = config.initial;
  let hasContent = false;

  for (const child of children) {
    if (child.type === 'text') {
      const value = config.measureText(child.content, available);
      result = config.combine(result, value);
      hasContent ||= value > 0;
    } else if (child.type === 'tag') {
      const remaining = config.combine === Math.max
        ? available
        : available - result;
      const value = getIntrinsic(child.tag, remaining);
      result = config.combine(result, value);
      hasContent ||= value > 0;
    }
  }

  if (config.requireContent && !hasContent) {
    return 0;
  }
  return Math.max(config.minResult, result);
}

/**
 * Get intrinsic dimension of a tag (parameterized for width/height)
 */
function getIntrinsicDimension(
  tag: TMLTag,
  available: number,
  dimensionAttr: 'width' | 'height',
  config: DimensionConfig,
  hugCalculator: (children: TMLNode[], available: number) => number
): number {
  const attr = tag.attributes[dimensionAttr];

  if (attr) {
    if (attr === config.fillToken) {
      return available;
    }
    if (attr === config.hugToken) {
      return hugCalculator(tag.children, available);
    }
    const parsed = parseInt(attr, 10);
    if (!isNaN(parsed)) {
      return parsed;
    }
  }

  return hugCalculator(tag.children, available);
}

// Width-specific implementations
function calculateHugWidthInternal(children: TMLNode[], availableWidth: number): number {
  return calculateHugDimensionInternal(children, availableWidth, WIDTH_CONFIG, getIntrinsicWidth);
}

function getIntrinsicWidth(tag: TMLTag, availableWidth: number): number {
  return getIntrinsicDimension(tag, availableWidth, 'width', WIDTH_CONFIG, calculateHugWidthInternal);
}

// Height-specific implementations
function calculateHugHeightInternal(children: TMLNode[], availableHeight: number): number {
  return calculateHugDimensionInternal(children, availableHeight, HEIGHT_CONFIG, getIntrinsicHeight);
}

function getIntrinsicHeight(tag: TMLTag, availableHeight: number): number {
  return getIntrinsicDimension(tag, availableHeight, 'height', HEIGHT_CONFIG, calculateHugHeightInternal);
}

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
  return resolveDimension(token, availableWidth, children, WIDTH_CONFIG, calculateHugWidthInternal);
}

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
  return resolveDimension(token, availableHeight, children, HEIGHT_CONFIG, calculateHugHeightInternal);
}

// ==========================================
// Gap and Padding Resolution
// ==========================================

/**
 * Size token mapping for gaps and padding
 * gap-0/p-0 -> 0, gap-1/p-1 -> 1, gap-2/p-2 -> 2, gap-3/p-3 -> 4
 */
const SIZE_MAP: Record<string, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 4,
};

/**
 * Resolve size token (gap or padding) to numeric value
 * @param token - Token string (e.g., 'gap-2', 'p-3')
 * @param prefix - Expected prefix ('gap-' or 'p-')
 * @returns Size in characters
 */
function resolveSizeToken(token: string | undefined, prefix: string): number {
  if (!token || !token.startsWith(prefix)) return 0;
  const suffix = token.slice(prefix.length);
  return SIZE_MAP[suffix] ?? 0;
}

/**
 * Resolve gap from TML token
 * @param token - Gap token (e.g., 'gap-0', 'gap-1', etc.)
 * @returns Gap size in characters
 */
export function resolveGap(token: string | undefined): number {
  return resolveSizeToken(token, 'gap-');
}

/**
 * Resolve padding from TML token
 * @param token - Padding token (e.g., 'p-0', 'p-1', etc.)
 * @returns Padding size in characters
 */
export function resolvePadding(token: string | undefined): number {
  return resolveSizeToken(token, 'p-');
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

  return allocateSpace(validChildren, totalWidth, totalHeight, gap, direction === 'dir-r' ? 'horizontal' : 'vertical');
}

interface AllocationConfig {
  isHorizontal: boolean;
  primarySize: number;
  secondarySize: number;
  getAttr: (tag: TMLTag) => string | undefined;
  measureText: (content: string) => number;
  calculateHug: (children: TMLNode[], available: number) => number;
  fillToken: string;
  hugToken: string;
}

function allocateSpace(
  children: TMLNode[],
  totalWidth: number,
  totalHeight: number,
  gap: number,
  direction: 'horizontal' | 'vertical'
): ChildLayout[] {
  const isHorizontal = direction === 'horizontal';

  const config: AllocationConfig = isHorizontal
    ? {
        isHorizontal: true,
        primarySize: totalWidth,
        secondarySize: totalHeight,
        getAttr: (tag) => tag.attributes.width,
        measureText: (content) => measureTextWidth(content, totalWidth),
        calculateHug: (childNodes, available) => calculateHugWidth(childNodes, available),
        fillToken: 'w-f',
        hugToken: 'w-h',
      }
    : {
        isHorizontal: false,
        primarySize: totalHeight,
        secondarySize: totalWidth,
        getAttr: (tag) => tag.attributes.height,
        measureText: (content) => measureTextHeight(content),
        calculateHug: (childNodes, available) => calculateHugHeight(childNodes, available),
        fillToken: 'h-f',
        hugToken: 'h-h',
      };

  const layouts: ChildLayout[] = [];
  const sizingInfo: ChildSizingInfo[] = [];

  // First pass: analyze each child
  let totalHugPrimary = 0;
  let fillCount = 0;
  let fixedPrimaryTotal = 0;

  for (const child of children) {
    if (child.type === 'text') {
      const textSize = config.measureText(child.content);
      sizingInfo.push({
        node: child,
        mode: 'hug',
        hugSize: textSize,
        fillWeight: 0,
      });
      totalHugPrimary += textSize;
    } else {
      const attr = config.getAttr(child.tag);
      const mode = getSizingMode(attr);

      if (mode === 'fill' || attr === config.fillToken) {
        sizingInfo.push({
          node: child,
          mode: 'fill',
          hugSize: 0,
          fillWeight: 1,
        });
        fillCount++;
      } else if (mode === 'hug' || attr === config.hugToken) {
        const hugSize = config.calculateHug([child], config.primarySize);
        sizingInfo.push({
          node: child,
          mode: 'hug',
          hugSize,
          fillWeight: 0,
        });
        totalHugPrimary += hugSize;
      } else if (mode === 'fixed') {
        const fixedSize = parseInt(attr!, 10);
        sizingInfo.push({
          node: child,
          mode: 'fixed',
          fixedSize,
          hugSize: fixedSize,
          fillWeight: 0,
        });
        fixedPrimaryTotal += fixedSize;
      } else {
        const hugSize = config.calculateHug([child], config.primarySize);
        sizingInfo.push({
          node: child,
          mode: 'hug',
          hugSize,
          fillWeight: 0,
        });
        totalHugPrimary += hugSize;
      }
    }
  }

  // Calculate remaining space for fill children
  const totalGap = Math.max(0, children.length - 1) * gap;
  const usedSpace = totalHugPrimary + fixedPrimaryTotal + totalGap;
  const remainingSpace = Math.max(0, config.primarySize - usedSpace);
  const fillSize = fillCount > 0 ? Math.floor(remainingSpace / fillCount) : 0;
  const fillRemainder = fillCount > 0 ? remainingSpace % fillCount : 0;

  // Second pass: assign positions and sizes
  let currentPos = 0;

  for (let i = 0; i < sizingInfo.length; i++) {
    const info = sizingInfo[i];

    let primary: number;
    if (info.mode === 'fill') {
      primary = fillSize + (i < fillRemainder ? 1 : 0);
    } else if (info.mode === 'fixed') {
      primary = info.fixedSize!;
    } else {
      primary = info.hugSize;
    }

    primary = Math.max(0, Math.min(primary, config.primarySize - currentPos));

    const layout: ChildLayout = isHorizontal
      ? { x: currentPos, y: 0, width: primary, height: config.secondarySize }
      : { x: 0, y: currentPos, width: config.secondarySize, height: primary };

    layouts.push(layout);
    currentPos += primary + gap;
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
