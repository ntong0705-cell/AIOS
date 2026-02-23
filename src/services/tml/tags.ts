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
  getIntrinsicHeight,
  getIntrinsicWidth,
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
  tracker?: StyleTracker;  // For style tracker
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

    // Use current tag for dimension measurement
    const tag: TMLTag = { name: 'Box', attributes, children };
    const explicitWidth = resolveWidth(attributes.w || attributes.width, context.width, children, tag);
    const explicitHeight = resolveHeight(attributes.h || attributes.height, context.height, children, tag);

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
      const title = attributes.title;
      let topBorder: string;
      
      if (title && width > title.length + 4) {
        const leftCount = Math.floor((width - 2 - title.length) / 2);
        const rightCount = width - 2 - title.length - leftCount;
        topBorder = chars.topLeft + chars.horizontal.repeat(leftCount) + title + chars.horizontal.repeat(rightCount) + chars.topRight;
      } else {
        topBorder = chars.topLeft + chars.horizontal.repeat(Math.max(0, width - 2)) + chars.topRight;
      }
      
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

        // Apply horizontal alignment for the child if it's not full-width
        let xOffset = 0;
        if (l.width < contentWidth) {
          if (align === 'center') {
            xOffset = Math.floor((contentWidth - l.width) / 2);
          } else if (align === 'right') {
            xOffset = contentWidth - l.width;
          }
        }

        const childContext: RenderContext = {
          ...context,
          x: startX + l.x + xOffset,
          y: startY + l.y,
          width: l.width,
          height: l.height,
          align,
          style,
        };

        if (child.type === 'tag') {
          const renderer = this.getTagRenderer(child.tag.name);
          if (renderer) {
            // Use the calculated l.height as the definitive height for the child Box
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

  protected getTagRenderer(name: string): TagRenderer | undefined {
    return getTagRenderer(name);
  }

  protected calculateTagHeight(tag: TMLTag, availableHeight: number): number {
    return calculateTagHeight(tag, availableHeight);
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
    
    // Create tag for measuring
    const tag: TMLTag = { name: 'Slot', attributes, children };
    const width = resolveWidth(attributes.w || attributes.width, context.width, children, tag);
    const height = resolveHeight(attributes.h || attributes.height, context.height, children, tag);

    // ID is required for slots
    if (!id) {
      console.warn('SlotRenderer: Missing required "id" attribute');
    }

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
  // Legacy/Synonym tags for backward compatibility with tests
  Stack: new BoxRenderer(),
  Ref: new SlotRenderer(),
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
// Global Height Calculation (Delegate to LayoutEngine)
// ==========================================

export function calculateTagHeight(tag: TMLTag, availableHeight: number): number {
  return getIntrinsicHeight(tag, availableHeight);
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
