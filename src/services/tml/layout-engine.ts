/**
 * PA-TML Layout Engine
 *
 * Implements Fill/Hug semantics and AutoJustify algorithm for Physical-Atomic TML.
 * This engine calculates layout dimensions and positions for atomic TML components.
 */

import type { TMLNode, TMLTag } from './tags';
import { BORDER_CHARS, type BorderStyle } from '@/schemas/constants';
import { createResolver } from '@/lib/utils';
import { getStringWidth } from '@/lib/char-utils';

// ==========================================
// Layout Interfaces
// ==========================================

export interface ChildLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SizingMode = 'fill' | 'hug' | 'auto' | 'fixed';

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

export const resolveColor = createResolver<string | undefined>(undefined, {
  'c-1': 'white',      
  'c-2': 'cyan',       
  'c-3': 'yellow',     
  'c-4': 'red',        
  'c-5': 'gray',       
});

export const resolveAlign = createResolver<'left' | 'center' | 'right'>('left', {
  's': 'left',
  'c': 'center',
  'e': 'right',
  'align-s': 'left',
  'align-c': 'center',
  'align-e': 'right',
  'left': 'left',
  'right': 'right',
});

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

export const resolveDirection = createResolver<'dir-r' | 'dir-c'>('dir-c', {
  'dir-r': 'dir-r',
  'dir-c': 'dir-c',
  'row': 'dir-r',
  'col': 'dir-c',
});

export const resolveFont = (token: string | undefined): boolean =>
  token === 'f-b' || token === 'bold' || token === 'true';

// ==========================================
// Dimension Measurement (Self-Contained)
// ==========================================

export function getIntrinsicWidth(tag: TMLTag, available: number): number {
  const border = resolveBorder(tag.attributes.border || tag.attributes.b);
  const paddingToken = tag.attributes.p || tag.attributes.padding;
  const padding = (paddingToken ? parseInt(paddingToken.replace('p-', ''), 10) : 0) || 0;
  
  const decoration = (border !== 'none' ? 2 : 0) + padding * 2;
  const internalAvailable = Math.max(0, available - decoration);
  
  const dir = resolveDirection(tag.attributes.dir);
  const isRow = dir === 'dir-r';
  const gap = parseInt((tag.attributes.gap || 'gap-0').replace('gap-', ''), 10) || 0;

  let contentWidth = 0;
  const validChildren = tag.children.filter(c => c.type === 'tag' || (c.type === 'text' && !/^\s*$/.test(c.content)));

  if (isRow) {
    for (let i = 0; i < validChildren.length; i++) {
      const child = validChildren[i];
      if (child.type === 'text') {
        contentWidth += Math.min(internalAvailable - contentWidth, getStringWidth(child.content.trim()));
      } else {
        contentWidth += getIntrinsicWidth(child.tag, internalAvailable - contentWidth);
      }
      if (i < validChildren.length - 1) contentWidth += gap;
    }
  } else {
    for (const child of validChildren) {
      if (child.type === 'text') {
        contentWidth = Math.max(contentWidth, Math.min(internalAvailable, getStringWidth(child.content.trim())));
      } else {
        contentWidth = Math.max(contentWidth, getIntrinsicWidth(child.tag, internalAvailable));
      }
    }
  }

  return contentWidth + decoration;
}

export function getIntrinsicHeight(tag: TMLTag, available: number): number {
  const border = resolveBorder(tag.attributes.border || tag.attributes.b);
  const paddingToken = tag.attributes.p || tag.attributes.padding;
  const padding = (paddingToken ? parseInt(paddingToken.replace('p-', ''), 10) : 0) || 0;
  
  const decoration = (border !== 'none' ? 2 : 0) + padding * 2;
  const internalAvailable = Math.max(0, available - decoration);
  
  const dir = resolveDirection(tag.attributes.dir);
  const isRow = dir === 'dir-r';
  const gap = parseInt((tag.attributes.gap || 'gap-0').replace('gap-', ''), 10) || 0;

  let contentHeight = 0;
  const validChildren = tag.children.filter(c => c.type === 'tag' || (c.type === 'text' && !/^\s*$/.test(c.content)));

  if (isRow) {
    for (const child of validChildren) {
      if (child.type === 'text') {
        contentHeight = Math.max(contentHeight, child.content.split('\n').filter(l => !/^\s*$/.test(l)).length);
      } else {
        contentHeight = Math.max(contentHeight, getIntrinsicHeight(child.tag, internalAvailable));
      }
    }
  } else {
    for (let i = 0; i < validChildren.length; i++) {
      const child = validChildren[i];
      if (child.type === 'tag') {
        contentHeight += getIntrinsicHeight(child.tag, internalAvailable - contentHeight);
      } else {
        contentHeight += child.content.split('\n').filter(l => !/^\s*$/.test(l)).length;
      }
      if (i < validChildren.length - 1) contentHeight += gap;
    }
  }

  const minHeight = border !== 'none' ? 3 : (validChildren.length > 0 ? 1 : 0);
  return Math.max(minHeight, contentHeight + decoration);
}

// ==========================================
// Resolution Logic
// ==========================================

export function resolveWidth(token: string | undefined, available: number, children?: TMLNode[], tag?: TMLTag): number {
  if (token === 'w-h' || (token === undefined && children && children.length > 0 && tag)) {
    return tag ? getIntrinsicWidth(tag, available) : available;
  }
  if (token === 'w-f' || token === undefined || token === 'w-a') return available;
  const parsed = parseInt(token, 10);
  return isNaN(parsed) ? available : Math.max(0, parsed);
}

export function resolveHeight(token: string | undefined, available: number, children?: TMLNode[], tag?: TMLTag): number {
  if (token === 'h-h' || (token === undefined && children && children.length > 0 && tag)) {
    return tag ? getIntrinsicHeight(tag, available) : available;
  }
  if (token === 'h-f' || token === undefined || token === 'h-a') return available;
  const parsed = parseInt(token, 10);
  return isNaN(parsed) ? available : Math.max(0, parsed);
}

export function resolvePadding(token: string | undefined): number {
  if (!token) return 0;
  const p = token.replace('p-', '');
  return { '0': 0, '1': 1, '2': 2, '3': 4 }[p] || 0;
}

export function resolveGap(token: string | undefined): number {
  if (!token) return 0;
  const g = token.replace('gap-', '');
  return { '0': 0, '1': 1, '2': 2, '3': 4 }[g] || 0;
}

// ==========================================
// AutoJustify Algorithm
// ==========================================

export function calculateChildSizes(
  children: TMLNode[],
  totalWidth: number,
  totalHeight: number,
  direction: 'dir-r' | 'dir-c',
  gap: number
): ChildLayout[] {
  const isRow = direction === 'dir-r';
  const layouts: ChildLayout[] = [];
  const validChildren = children.filter(c => c.type === 'tag' || (c.type === 'text' && !/^\s*$/.test(c.content)));

  if (validChildren.length === 0) return [];

  const primarySize = isRow ? totalWidth : totalHeight;
  const secondarySize = isRow ? totalHeight : totalWidth;

  // Analysis pass
  let totalHug = 0;
  let fillCount = 0;
  const sizing: { mode: 'fill' | 'hug', size: number }[] = [];

  for (const child of validChildren) {
    if (child.type === 'text') {
      const size = isRow ? getStringWidth(child.content.trim()) : child.content.split('\n').filter(l => !/^\s*$/.test(l)).length;
      sizing.push({ mode: 'hug', size });
      totalHug += size;
    } else {
      const attr = isRow ? (child.tag.attributes.w || child.tag.attributes.width) : (child.tag.attributes.h || child.tag.attributes.height);
      if (attr === 'w-f' || attr === 'h-f') {
        sizing.push({ mode: 'fill', size: 0 });
        fillCount++;
      } else {
        const size = isRow ? getIntrinsicWidth(child.tag, totalWidth) : getIntrinsicHeight(child.tag, totalHeight);
        sizing.push({ mode: 'hug', size });
        totalHug += size;
      }
    }
  }

  const totalGap = (validChildren.length - 1) * gap;
  const remaining = Math.max(0, primarySize - totalHug - totalGap);
  const fillSize = fillCount > 0 ? Math.floor(remaining / fillCount) : 0;

  let currentPos = 0;
  for (let i = 0; i < validChildren.length; i++) {
    const s = sizing[i];
    const size = s.mode === 'fill' ? fillSize : s.size;
    
    if (isRow) {
      layouts.push({ x: currentPos, y: 0, width: size, height: secondarySize });
    } else {
      layouts.push({ x: 0, y: currentPos, width: secondarySize, height: size });
    }
    currentPos += size + gap;
  }

  return layouts;
}
