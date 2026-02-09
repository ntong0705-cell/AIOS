/**
 * AIOS Renderer Utilities
 * Shared utilities for string manipulation, border rendering, and layout.
 */

import { getStringWidth, cropString, wrapText, padToWidth } from '../../lib/char-utils';

export { getStringWidth, cropString, wrapText, padToWidth };

/**
 * Truncate text with an ellipsis if it exceeds maxWidth.
 */
export function truncateText(text: string, maxWidth: number, ellipsis: string = '…'): string {
  if (getStringWidth(text) <= maxWidth) return text;
  
  const ellipsisWidth = getStringWidth(ellipsis);
  if (maxWidth <= ellipsisWidth) return ellipsis.slice(0, maxWidth);
  
  return cropString(text, maxWidth - ellipsisWidth) + ellipsis;
}

/**
 * Crop a multiline string to specific dimensions.
 */
export function cropToDimensions(text: string, width: number, height: number): string {
  const lines = text.split('\n');
  const croppedLines: string[] = [];

  for (let i = 0; i < height; i++) {
    if (i < lines.length) {
      croppedLines.push(padToWidth(cropString(lines[i], width), width));
    } else {
      croppedLines.push(' '.repeat(width));
    }
  }

  return croppedLines.join('\n');
}

/** Border character sets */
export const BORDER_CHARS = {
  single: { topLeft: '┌', topRight: '┐', bottomLeft: '└', bottomRight: '┘', horizontal: '─', vertical: '│' },
  double: { topLeft: '╔', topRight: '╗', bottomLeft: '╚', bottomRight: '╝', horizontal: '═', vertical: '║' },
  round: { topLeft: '╭', topRight: '╮', bottomLeft: '╰', bottomRight: '╯', horizontal: '─', vertical: '│' },
  classic: { topLeft: '+', topRight: '+', bottomLeft: '+', bottomRight: '+', horizontal: '-', vertical: '|' },
};

/**
 * Get border characters for a specific style.
 */
export function getBorderChars(style: string = 'single') {
  return BORDER_CHARS[style as keyof typeof BORDER_CHARS] || BORDER_CHARS.single;
}

/**
 * Create a horizontal border line.
 */
export function createHorizontalBorder(width: number, style: string = 'single', isTop: boolean = true): string {
  const chars = getBorderChars(style);
  const left = isTop ? chars.topLeft : chars.bottomLeft;
  const right = isTop ? chars.topRight : chars.bottomRight;
  
  if (width <= 1) return left + right;
  
  const middle = chars.horizontal.repeat(width - 2);
  return left + middle + right;
}

/**
 * Create a title bar for a box.
 */
export function createTitleBar(width: number, style: string = 'single', title: string): string {
  const chars = getBorderChars(style);
  const titleStr = ` ${title} `;
  const availableWidth = Math.max(0, width - 2);
  
  if (getStringWidth(titleStr) > availableWidth) {
    const truncatedTitle = truncateText(title, availableWidth - 2);
    const displayTitle = ` ${truncatedTitle} `;
    return chars.topLeft + displayTitle.padEnd(availableWidth, chars.horizontal) + chars.topRight;
  }
  
  const sideWidth = Math.floor((availableWidth - getStringWidth(titleStr)) / 2);
  const leftPad = chars.horizontal.repeat(sideWidth);
  const rightPad = chars.horizontal.repeat(availableWidth - getStringWidth(titleStr) - sideWidth);
  
  return chars.topLeft + leftPad + titleStr + rightPad + chars.topRight;
}

/**
 * Calculate flex layout dimensions for children.
 */
export function calculateFlexLayout(children: any[], width: number, height: number, direction: 'row' | 'column' = 'column') {
  if (children.length === 0) return { dimensions: [], totalWeight: 0 };
  
  const totalWeight = children.reduce((sum, child) => sum + (child.flexWeight || 1), 0);
  const dimensions: Array<{ width: number; height: number }> = [];
  
  let remainingWidth = width;
  let remainingHeight = height;
  
  children.forEach((child, i) => {
    const weight = child.flexWeight || 1;
    const isLast = i === children.length - 1;
    
    let childWidth, childHeight;
    
    if (direction === 'column') {
      childWidth = width;
      childHeight = isLast ? remainingHeight : Math.floor((height * weight) / totalWeight);
      remainingHeight -= childHeight;
    } else {
      childHeight = height;
      childWidth = isLast ? remainingWidth : Math.floor((width * weight) / totalWeight);
      remainingWidth -= childWidth;
    }
    
    dimensions.push({ width: childWidth, height: childHeight });
  });
  
  return { dimensions, totalWeight };
}

/**
 * Get spacing based on compact mode.
 */
export function getCompactSpacing(spacing: number, compact?: boolean): number {
  if (!compact) return spacing;
  return Math.floor(spacing / 2);
}

/**
 * Get border style based on compact mode.
 */
export function getCompactBorderStyle(style?: string, compact?: boolean): string {
  if (!compact) return style || 'single';
  return style || 'classic';
}