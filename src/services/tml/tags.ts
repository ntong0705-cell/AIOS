/**
 * TML Tag Handlers - PA-TML (Physical-Atomic TML) Implementation
 *
 * Implements rendering using only 3 atomic primitives:
 * - BoxRenderer: Handles layout (Space/Matter)
 * - TextRenderer: Handles content (Information/Light)
 * - SlotRenderer: Handles interaction anchors (Causality)
 */

import type { AnsiBuffer, AnsiStyle } from './ansi-buffer';
import type { SimulationBuffer } from './simulation-buffer';
import { BORDER_CHARS, type BorderStyle, ANSI_ESCAPE_CODES } from '@/schemas/constants';
import { cropString, getStringWidth } from '@/lib/char-utils';
import type { RefRegistry } from './ref-registry';
import type { StyleTracker } from './style-tracker';
import { BaseRenderer } from './base-renderer';

import {
  resolveWidth,
  resolveHeight,
  resolveDirection,
  resolveAlign,
  resolveBorder,
  resolveColor,
  resolveFont,
  resolveGap,
  resolvePadding,
  calculateChildSizes,
  calculateHugHeight,
  calculateHugWidth,
} from './layout-engine';

/** Buffer type that accepts both AnsiBuffer and SimulationBuffer */
export type RenderBuffer = AnsiBuffer | SimulationBuffer;

/** TML Tag interface - 3 atomic primitives + dynamically registered tags */
export interface TMLTag {
  name: 'Box' | 'Text' | 'Slot' | 'Color' | 'Effect' | string;
  attributes: Record<string, string>;
  children: TMLNode[];
}

/** TML Node types */
export type TMLNode =
  | { type: 'tag'; tag: TMLTag }
  | { type: 'text'; content: string };

/** Tag renderer interface - re-exported from base-renderer */
export type { TagRenderer } from './base-renderer';
import type { TagRenderer } from './base-renderer';

/** Render context for layout calculations */
export interface RenderContext {
  x: number;
  y: number;
  width: number;
  height: number;
  style?: AnsiStyle;
  align?: 'left' | 'center' | 'right';
  registry?: RefRegistry;  // For Slot registration
  tracker?: StyleTracker;  // For style tracking
  traceId?: string;        // For causality tracing
}

// ==========================================
// 1. BoxRenderer - Layout (Space/Matter)
// ==========================================

/** BoxRenderer - Handles layout only (Space/Matter) */
export class BoxRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    // Resolve semantic tokens
    const borderStyle = resolveBorder(attributes.border || attributes.b);
    const gap = resolveGap(attributes.gap);
    const padding = resolvePadding(attributes.p || attributes.padding);
    const align = resolveAlign(attributes.align);
    const flexDirection = resolveDirection(attributes.dir);
    const id = attributes.id;

    const explicitWidth = resolveWidth(attributes.w || attributes.width, context.width, children);
    const explicitHeight = resolveHeight(attributes.h || attributes.height, context.height, children);

    // Style for borders
    const borderColor = resolveColor(attributes.bc || attributes.borderColor || attributes.c || attributes.color);
    const bgColor = resolveColor(attributes.bg || attributes.bgColor);
    
    const style: AnsiStyle = {
      ...context.style,
      color: borderColor || context.style?.color,
      bgColor: bgColor || context.style?.bgColor,
    };

    // Layout pre-flight: validate dimensions and log any clipping
    const layout = this.validateLayout(
      'Box',
      explicitWidth,
      explicitHeight,
      context.width,
      context.height,
      { x: context.x, y: context.y, id, traceId: context.traceId }
    );

    const { width, height } = layout;

    // Hard clip check (silent return after logging)
    if (width <= 0 || height <= 0) return;

    const chars = BORDER_CHARS[borderStyle] || BORDER_CHARS.single;
    const hasBorder = borderStyle !== 'none';

    // Draw background if set
    if (style.bgColor) {
      buffer.fillRect(context.x, context.y, width, height, ' ', style);
    }

    // Draw top border
    if (hasBorder) {
      const topBorder = chars.topLeft + chars.horizontal.repeat(Math.max(0, width - 2)) + chars.topRight;
      buffer.writeLine(context.y, topBorder, context.x, style);
    }

    // Draw side borders
    for (let row = 1; row < height - 1; row++) {
      const y = context.y + row;
      if (y >= buffer.height) break;

      if (hasBorder) {
        buffer.write(context.x, y, chars.vertical, style);
        buffer.write(context.x + width - 1, y, chars.vertical, style);
      }
    }

    // Draw bottom border
    if (hasBorder && height > 1) {
      const bottomY = context.y + height - 1;
      if (bottomY < buffer.height) {
        const bottomBorder = chars.bottomLeft + chars.horizontal.repeat(Math.max(0, width - 2)) + chars.bottomRight;
        buffer.writeLine(bottomY, bottomBorder, context.x, style);
      }
    }

    // Render children using AutoJustify layout engine
    const borderAdjustment = hasBorder ? 2 : 0;
    const paddingAdjustment = padding * 2;
    const contentWidth = Math.max(0, width - borderAdjustment - paddingAdjustment);
    const contentHeight = Math.max(0, height - borderAdjustment - paddingAdjustment);

    if (contentWidth > 0 && contentHeight > 0) {
      const childLayouts = calculateChildSizes(
        children,
        contentWidth,
        contentHeight,
        flexDirection,
        gap
      );

      const startX = context.x + (hasBorder ? 1 : 0) + padding;
      const startY = context.y + (hasBorder ? 1 : 0) + padding;

      // Filter children same way as calculateChildSizes to match indices
      const validChildren = children.filter(
        (c) => c.type === 'tag' || (c.type === 'text' && !/^\s*$/.test(c.content))
      );

      for (let i = 0; i < childLayouts.length; i++) {
        const child = validChildren[i];
        const l = childLayouts[i];

        const childContext: RenderContext = {
          ...context,
          x: startX + l.x,
          y: startY + l.y,
          width: l.width,
          height: l.height,
          align,
          style,
        };

        if (child.type === 'tag') {
          const renderer = this.getTagRenderer(child.tag.name);
          if (renderer) {
            renderer.render(buffer, child.tag.attributes, child.tag.children, childContext);
          }
        } else {
          const lines = this.processTextNode(child.content, l.width, align);
          for (let row = 0; row < lines.length && row < l.height; row++) {
            buffer.writeLine(childContext.y + row, lines[row], childContext.x, style);
          }
        }
      }
    }
  }

  protected getTagRenderer(name: string): TagRenderer | undefined {
    return getTagRenderer(name);
  }

  protected calculateTagHeight(tag: TMLTag, availableHeight: number): number {
    return calculateTagHeight(tag, availableHeight);
  }
}

// ==========================================
// 2. TextRenderer - Content (Information/Light)
// ==========================================

/** TextRenderer - Handles content only (Information/Light) */
export class TextRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    // Resolve semantic tokens
    const color = resolveColor(attributes.c || attributes.color);
    const bold = resolveFont(attributes.f || attributes.font);
    const align = resolveAlign(attributes.align || context.align);

    // Build style from semantic tokens
    const style: AnsiStyle = {
      ...context.style,
      color: color || context.style?.color,
      bold: bold || context.style?.bold,
    };

    // Render children with the computed style
    this.renderChildren(buffer, children, { ...context, style, align });
  }
}

// ==========================================
// 3. SlotRenderer - Interaction (Causality)
// ==========================================

/** SlotRenderer - Handles interaction anchors (Causality) */
export class SlotRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const id = attributes.id;
    const type = attributes.type || 'click';
    const meta = attributes.meta ? this.parseMeta(attributes.meta) : undefined;
    const explicitWidth = resolveWidth(attributes.w || attributes.width, context.width);
    const explicitHeight = resolveHeight(attributes.h || attributes.height, context.height);

    // ID is required for slots
    if (!id) {
      console.warn('SlotRenderer: Missing required "id" attribute');
    }

    const width = Math.min(explicitWidth || this.calculateRenderedWidth(children, context), context.width);
    const height = Math.min(explicitHeight || this.calculateRenderedHeight(children, context), context.height);

    // Register to RefRegistry if available
    if (context.registry && id) {
      context.registry.register(id, {
        id,
        x: context.x,
        y: context.y,
        width,
        height,
        type,
        meta,
      });
    }

    // Render children (visual representation)
    if (children.length > 0) {
      this.renderChildren(buffer, children, { ...context, width, height });
    } else {
      // Render slot indicator if empty
      this.renderSlotIndicator(buffer, id || '?', type, { ...context, width, height });
    }
  }

  private parseMeta(metaStr: string): Record<string, unknown> | undefined {
    try {
      return JSON.parse(metaStr);
    } catch {
      return undefined;
    }
  }

  private renderSlotIndicator(
    buffer: RenderBuffer,
    id: string,
    type: string,
    context: RenderContext
  ): void {
    const indicator = `[${id}]`;
    const style: AnsiStyle = {
      color: 'cyan',
      bold: true,
    };

    // Center the indicator if possible
    const availableWidth = context.width;
    const indicatorWidth = getStringWidth(indicator);
    const x = context.x + Math.max(0, Math.floor((availableWidth - indicatorWidth) / 2));
    const y = context.y + Math.floor(context.height / 2);

    if (y < buffer.height && x < buffer.width) {
      buffer.writeLine(y, indicator, x, style);
    }
  }

  private calculateRenderedWidth(
    children: TMLNode[],
    context: RenderContext
  ): number {
    if (children.length === 0) return 4; // Default width for empty slot indicator

    let maxWidth = 0;
    for (const child of children) {
      if (child.type === 'text') {
        const lines = child.content.split('\n');
        for (const line of lines) {
          maxWidth = Math.max(maxWidth, getStringWidth(line.trim()));
        }
      } else if (child.type === 'tag') {
        // Estimate based on tag type
        const explicitWidth = resolveWidth(child.tag.attributes.w || child.tag.attributes.width, context.width);
        maxWidth = Math.max(maxWidth, explicitWidth || context.width);
      }
    }
    return Math.min(maxWidth, context.width);
  }

  private calculateRenderedHeight(
    children: TMLNode[],
    context: RenderContext
  ): number {
    if (children.length === 0) return 1; // Default height for empty slot

    let height = 0;
    for (const child of children) {
      if (child.type === 'text') {
        height += Math.max(1, this.countContentLines(child.content));
      } else if (child.type === 'tag') {
        height += this.calculateTagHeight(child.tag, context.height - height);
      }
    }
    return Math.min(height, context.height);
  }

  // Override to use imported functions
  protected getTagRenderer(name: string): TagRenderer | undefined {
    return getTagRenderer(name);
  }

  protected calculateTagHeight(tag: TMLTag, availableHeight: number): number {
    return calculateTagHeight(tag, availableHeight);
  }
}

// ==========================================
// Renderer Registry
// ==========================================

/** Registry of tag renderers - only 3 atomic primitives */
const tagRenderers: Record<string, TagRenderer> = {
  Box: new BoxRenderer(),    // Space/Matter - layout
  Text: new TextRenderer(),  // Information/Light - content
  Slot: new SlotRenderer(),  // Causality - interaction
};

/** Get a tag renderer by name */
export function getTagRenderer(name: string): TagRenderer | undefined {
  return tagRenderers[name];
}

/** Register a custom tag renderer */
export function registerTagRenderer(name: string, renderer: TagRenderer): void {
  tagRenderers[name] = renderer;
}

// ==========================================
// Height Calculation
// ==========================================

/** Calculate the actual height used by a tag based on its children */
export function calculateTagHeight(tag: TMLTag, availableHeight: number): number {
  const explicitHeight = resolveHeight(tag.attributes.h || tag.attributes.height, availableHeight, tag.children);
  const borderStyle = resolveBorder(tag.attributes.border || tag.attributes.b);
  const hasBorder = borderStyle !== 'none';
  const padding = resolvePadding(tag.attributes.p || tag.attributes.padding);

  // If explicit height is set, use it (clamped to available)
  if (explicitHeight !== undefined) {
    return Math.min(explicitHeight, availableHeight);
  }

  // Calculate based on children for Box tags
  if (tag.name === 'Box') {
    const flexDirection = resolveDirection(tag.attributes.dir);
    const gap = resolveGap(tag.attributes.gap);
    const borderSpace = hasBorder ? 2 : 0;
    const paddingSpace = padding * 2;

    if (flexDirection === 'dir-r') {
      // Row direction - height is max of children + borders + padding
      let maxHeight = 0;
      for (const child of tag.children) {
        let childHeight = 0;
        if (child.type === 'tag') {
          childHeight = calculateTagHeight(child.tag, availableHeight - borderSpace - paddingSpace);
        } else if (child.type === 'text') {
          if (!/^\s*$/.test(child.content)) {
            childHeight = child.content.trim().split('\n').length;
          }
        }
        maxHeight = Math.max(maxHeight, childHeight);
      }
      return Math.min(Math.max(maxHeight + borderSpace + paddingSpace, hasBorder ? 3 : 1), availableHeight);
    } else {
      // Column direction - sum of children + gaps + borders + padding
      let totalHeight = 0;
      const validChildren = tag.children.filter(c => c.type === 'tag' || !/^\s*$/.test(c.content));

      for (let i = 0; i < validChildren.length; i++) {
        const child = validChildren[i];
        if (child.type === 'tag') {
          totalHeight += calculateTagHeight(child.tag, availableHeight - borderSpace - paddingSpace - totalHeight);
        } else if (child.type === 'text') {
          totalHeight += child.content.trim().split('\n').length;
        }
        if (i < validChildren.length - 1) totalHeight += gap;
      }
      return Math.min(Math.max(totalHeight + borderSpace + paddingSpace, hasBorder ? 3 : 1), availableHeight);
    }
  }

  // Text tags take as many lines as their children
  if (tag.name === 'Text') {
    let height = 0;
    for (const child of tag.children) {
      if (child.type === 'text') {
        height += child.content.trim().split('\n').length;
      } else if (child.type === 'tag') {
        height += calculateTagHeight(child.tag, availableHeight - height);
      }
    }
    return Math.min(Math.max(height, 1), availableHeight);
  }

  // Slot tags just pass through to children or use default if empty
  if (tag.name === 'Slot') {
    if (tag.children.length === 0) return 1;

    let totalHeight = 0;
    for (const child of tag.children) {
      if (child.type === 'tag') {
        totalHeight += calculateTagHeight(child.tag, availableHeight - totalHeight);
      } else if (child.type === 'text') {
        if (!/^\s*$/.test(child.content)) {
          totalHeight += child.content.trim().split('\n').length;
        }
      }
    }
    return Math.min(Math.max(totalHeight, 1), availableHeight);
  }

  return Math.min(1, availableHeight);
}

// ==========================================
// Node Tree Rendering
// ==========================================

/** Render a TML node tree to the buffer */
export function renderNodeTree(
  buffer: RenderBuffer,
  nodes: TMLNode[],
  context?: Partial<RenderContext>
): void {
  const fullContext: RenderContext = {
    x: 0,
    y: 0,
    width: buffer.width,
    height: buffer.height,
    ...context,
  };

  let currentY = fullContext.y;

  for (const node of nodes) {
    if (currentY >= fullContext.y + fullContext.height) break;

    if (node.type === 'text') {
      // Skip nodes that are purely whitespace
      if (/^\s*$/.test(node.content)) {
        continue;
      }

      const lines = node.content.split('\n');
      for (const line of lines) {
        if (currentY >= fullContext.y + fullContext.height) break;
        // Trim individual lines to remove indentation from TML source
        const trimmedLine = line.trim();
        if (trimmedLine === '') continue;

        const cropped = cropString(trimmedLine, fullContext.width);
        buffer.writeLine(currentY, cropped, fullContext.x, fullContext.style);
        currentY++;
      }
    } else if (node.type === 'tag') {
      const renderer = getTagRenderer(node.tag.name);
      if (renderer) {
        const tagHeight = calculateTagHeight(node.tag, fullContext.y + fullContext.height - currentY);
        renderer.render(buffer, node.tag.attributes, node.tag.children, {
          ...fullContext,
          y: currentY,
          height: tagHeight,
        });
        currentY += tagHeight;
      } else {
        // Unknown tag: render children as transparent container
        renderNodeTree(buffer, node.tag.children, {
          ...fullContext,
          y: currentY,
        });
      }
    }
  }
}
