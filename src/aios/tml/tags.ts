/**
 * TML Tag Handlers
 * Implements rendering for Box, Stack, and Ref tags.
 */

import type { AnsiBuffer, AnsiStyle } from './ansi-buffer';
import { BORDER_CHARS, type BorderStyle } from '../renderer/utils/border';
import { cropString, getStringWidth } from '../renderer/utils/text';

/** TML Tag interface */
export interface TMLTag {
  name: 'Box' | 'Stack' | 'Ref';
  attributes: Record<string, string>;
  children: TMLNode[];
}

/** TML Node types */
export type TMLNode =
  | { type: 'tag'; tag: TMLTag }
  | { type: 'text'; content: string };

/** Tag renderer interface */
export interface TagRenderer {
  render(
    buffer: AnsiBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void;
}

/** Render context for layout calculations */
export interface RenderContext {
  x: number;
  y: number;
  width: number;
  height: number;
  style?: AnsiStyle;
}

/** Box tag renderer - draws bordered container */
export class BoxRenderer implements TagRenderer {
  render(
    buffer: AnsiBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const borderStyle = (attributes.border as BorderStyle) || 'single';
    const title = attributes.title || '';
    const explicitWidth = attributes.width ? parseInt(attributes.width, 10) : undefined;
    const explicitHeight = attributes.height ? parseInt(attributes.height, 10) : undefined;

    // Calculate dimensions
    // context.width/height represent the available space from context.x/y
    const width = Math.min(
      explicitWidth || context.width,
      context.width
    );
    const height = Math.min(
      explicitHeight || context.height,
      context.height
    );

    // Hard clip check
    if (width <= 0 || height <= 0) return;
    if (context.x >= buffer.width || context.y >= buffer.height) return;

    const chars = BORDER_CHARS[borderStyle] || BORDER_CHARS.single;

    // Draw top border with optional title
    if (borderStyle !== 'none') {
      if (title && width > 4) {
        // Title bar: ┌ Title ──┐
        const maxTitleWidth = Math.max(0, width - 4);
        const displayTitle = cropString(title, maxTitleWidth);
        const leftPad = Math.floor((maxTitleWidth - getStringWidth(displayTitle)) / 2);
        const rightPad = maxTitleWidth - getStringWidth(displayTitle) - leftPad;

        buffer.write(context.x, context.y, chars.topLeft, context.style);
        buffer.writeLine(context.y, ' '.repeat(leftPad) + displayTitle + ' '.repeat(rightPad), context.x + 1, context.style);
        buffer.write(context.x + width - 1, context.y, chars.topRight, context.style);
      } else {
        // Plain border: ┌─────┐
        const topBorder = chars.topLeft + chars.horizontal.repeat(Math.max(0, width - 2)) + chars.topRight;
        buffer.writeLine(context.y, topBorder, context.x, context.style);
      }
    }

    // Draw side borders and content area
    for (let row = 1; row < height - 1; row++) {
      const y = context.y + row;
      if (y >= buffer.height) break;

      if (borderStyle !== 'none') {
        buffer.write(context.x, y, chars.vertical, context.style);
        buffer.write(context.x + width - 1, y, chars.vertical, context.style);
      }
    }

    // Draw bottom border
    if (borderStyle !== 'none' && height > 1) {
      const bottomY = context.y + height - 1;
      if (bottomY < buffer.height) {
        const bottomBorder = chars.bottomLeft + chars.horizontal.repeat(Math.max(0, width - 2)) + chars.bottomRight;
        buffer.writeLine(bottomY, bottomBorder, context.x, context.style);
      }
    }

    // Render children in the content area
    const contentX = context.x + (borderStyle !== 'none' ? 1 : 0);
    const contentY = context.y + (borderStyle !== 'none' ? 1 : 0);
    const contentWidth = width - (borderStyle !== 'none' ? 2 : 0);
    const contentHeight = height - (borderStyle !== 'none' ? 2 : 0);

    if (contentWidth > 0 && contentHeight > 0) {
      const childContext: RenderContext = {
        x: contentX,
        y: contentY,
        width: contentWidth,
        height: contentHeight,
        style: context.style,
      };

      this.renderChildren(buffer, children, childContext);
    }
  }

  private renderChildren(
    buffer: AnsiBuffer,
    children: TMLNode[],
    context: RenderContext
  ): void {
    let currentY = context.y;

    for (const child of children) {
      if (currentY >= context.y + context.height) break;

      if (child.type === 'text') {
        // Skip whitespace-only text nodes
        if (/^\s*$/.test(child.content)) {
          continue;
        }
        const lines = child.content.split('\n');
        for (const line of lines) {
          if (currentY >= context.y + context.height) break;
          const cropped = cropString(line, context.width);
          buffer.writeLine(currentY, cropped, context.x, context.style);
          currentY++;
        }
      } else if (child.type === 'tag') {
        const renderer = getTagRenderer(child.tag.name);
        if (renderer) {
          // Calculate the height this tag will use
          const tagHeight = calculateTagHeight(child.tag, context.y + context.height - currentY);
          renderer.render(buffer, child.tag.attributes, child.tag.children, {
            ...context,
            y: currentY,
            height: tagHeight,
          });
          currentY += tagHeight;
        }
      }
    }
  }
}

/** Stack tag renderer - row/column layout */
export class StackRenderer implements TagRenderer {
  render(
    buffer: AnsiBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const direction = attributes.dir === 'row' ? 'row' : 'col';

    if (children.length === 0) return;

    if (direction === 'row') {
      this.renderRow(buffer, children, context);
    } else {
      this.renderColumn(buffer, children, context);
    }
  }

  private renderRow(
    buffer: AnsiBuffer,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const childWidth = Math.floor(context.width / children.length);
    let currentX = context.x;

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const isLast = i === children.length - 1;
      const width = isLast
        ? context.width - (currentX - context.x)
        : childWidth;

      if (currentX >= context.x + context.width) break;

      const childContext: RenderContext = {
        ...context,
        x: currentX,
        width: Math.max(0, width),
      };

      if (child.type === 'tag') {
        const renderer = getTagRenderer(child.tag.name);
        if (renderer) {
          renderer.render(buffer, child.tag.attributes, child.tag.children, childContext);
        }
      } else if (child.type === 'text') {
        // Skip whitespace-only text nodes
        if (/^\s*$/.test(child.content)) {
          continue;
        }
        const cropped = cropString(child.content, width);
        buffer.writeLine(context.y, cropped, currentX, context.style);
      }

      currentX += width;
    }
  }

  private renderColumn(
    buffer: AnsiBuffer,
    children: TMLNode[],
    context: RenderContext
  ): void {
    let currentY = context.y;
    const remainingHeight = context.height;

    // First pass: calculate the actual height needed for each child
    const childHeights: number[] = [];
    let totalHeight = 0;

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      let height = 0;

      if (child.type === 'tag') {
        height = calculateTagHeight(child.tag, remainingHeight - totalHeight);
      } else if (child.type === 'text') {
        const nonEmptyLines = child.content.split('\n').filter(line => line.trim());
        height = Math.max(0, nonEmptyLines.length);
      }

      childHeights.push(height);
      totalHeight += height;
    }

    // If total height exceeds available, scale down proportionally
    const scaleFactor = totalHeight > remainingHeight ? remainingHeight / totalHeight : 1;

    // Second pass: render each child
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const isLast = i === children.length - 1;
      let height = Math.floor(childHeights[i] * scaleFactor);

      // Last child takes remaining space to avoid rounding errors
      if (isLast) {
        height = context.height - (currentY - context.y);
      }

      if (currentY >= context.y + context.height) break;
      if (height <= 0) continue;

      const childContext: RenderContext = {
        ...context,
        y: currentY,
        height: Math.max(0, height),
      };

      if (child.type === 'tag') {
        const renderer = getTagRenderer(child.tag.name);
        if (renderer) {
          renderer.render(buffer, child.tag.attributes, child.tag.children, childContext);
        }
      } else if (child.type === 'text') {
        // Skip whitespace-only text nodes
        if (/^\s*$/.test(child.content)) {
          currentY += height;
          continue;
        }
        const lines = child.content.split('\n');
        for (const line of lines) {
          if (currentY >= context.y + context.height) break;
          const cropped = cropString(line, context.width);
          buffer.writeLine(currentY, cropped, context.x, context.style);
          currentY++;
        }
        continue;
      }

      currentY += height;
    }
  }
}

/** Ref tag renderer - reference marker (minimal rendering) */
export class RefRenderer implements TagRenderer {
  render(
    buffer: AnsiBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const id = attributes.id || '';

    // Ref is primarily a semantic marker, render children with optional ID prefix
    // In a minimal implementation, we just render children
    // The ID can be used for reference indexing but doesn't affect visual output

    for (const child of children) {
      if (child.type === 'text') {
        // Skip whitespace-only text nodes
        if (/^\s*$/.test(child.content)) {
          continue;
        }
        const lines = child.content.split('\n');
        let currentY = context.y;
        for (const line of lines) {
          if (currentY >= context.y + context.height) break;
          const cropped = cropString(line, context.width);
          buffer.writeLine(currentY, cropped, context.x, context.style);
          currentY++;
        }
      } else if (child.type === 'tag') {
        const renderer = getTagRenderer(child.tag.name);
        if (renderer) {
          renderer.render(buffer, child.tag.attributes, child.tag.children, context);
        }
      }
    }
  }
}

/** Registry of tag renderers */
const tagRenderers: Record<string, TagRenderer> = {
  Box: new BoxRenderer(),
  Stack: new StackRenderer(),
  Ref: new RefRenderer(),
};

/** Get a tag renderer by name */
export function getTagRenderer(name: string): TagRenderer | undefined {
  return tagRenderers[name];
}

/** Register a custom tag renderer */
export function registerTagRenderer(name: string, renderer: TagRenderer): void {
  tagRenderers[name] = renderer;
}

/** Check if text is whitespace-only */
function isWhitespaceOnly(text: string): boolean {
  return /^\s*$/.test(text);
}

/** Calculate the actual height used by a tag based on its children */
function calculateTagHeight(tag: TMLTag, availableHeight: number): number {
  const explicitHeight = tag.attributes.height ? parseInt(tag.attributes.height, 10) : undefined;
  const borderStyle = tag.attributes.border as BorderStyle;
  const hasBorder = borderStyle !== 'none' && tag.name === 'Box';

  // If explicit height is set, use it (clamped to available)
  if (explicitHeight) {
    return Math.min(explicitHeight, availableHeight);
  }

  // Calculate based on children for Box tags
  if (tag.name === 'Box') {
    // Count content lines in children (recursively calculate for nested tags)
    let contentLines = 0;
    for (const child of tag.children) {
      if (child.type === 'text') {
        const nonEmptyLines = child.content.split('\n').filter(line => line.trim());
        contentLines += Math.max(0, nonEmptyLines.length);
      } else if (child.type === 'tag') {
        // Recursively calculate height for nested tags
        contentLines += calculateTagHeight(child.tag, availableHeight);
      }
    }
    // Add border space (top and bottom)
    const borderSpace = hasBorder ? 2 : 0;
    // Minimum height: border needs at least 3 lines (top border, content, bottom border)
    const minHeight = hasBorder ? 3 : 1;
    return Math.min(Math.max(contentLines + borderSpace, minHeight), availableHeight);
  }

  // For Stack and other tags, calculate based on children
  if (tag.name === 'Stack') {
    const dir = tag.attributes.dir === 'row' ? 'row' : 'col';
    if (dir === 'col') {
      let totalHeight = 0;
      for (const child of tag.children) {
        if (child.type === 'tag') {
          totalHeight += calculateTagHeight(child.tag, availableHeight - totalHeight);
        } else if (child.type === 'text') {
          const nonEmptyLines = child.content.split('\n').filter(line => line.trim());
          totalHeight += Math.max(0, nonEmptyLines.length);
        }
      }
      return Math.min(Math.max(totalHeight, 1), availableHeight);
    } else {
      // Row direction - height is max of children
      let maxHeight = 0;
      for (const child of tag.children) {
        if (child.type === 'tag') {
          maxHeight = Math.max(maxHeight, calculateTagHeight(child.tag, availableHeight));
        }
      }
      return Math.min(Math.max(maxHeight, 1), availableHeight);
    }
  }

  // Ref tags just pass through to children
  if (tag.name === 'Ref') {
    let totalHeight = 0;
    for (const child of tag.children) {
      if (child.type === 'tag') {
        totalHeight += calculateTagHeight(child.tag, availableHeight - totalHeight);
      } else if (child.type === 'text') {
        const nonEmptyLines = child.content.split('\n').filter(l => l.trim());
        totalHeight += Math.max(0, nonEmptyLines.length);
      }
    }
    return Math.min(Math.max(totalHeight, 1), availableHeight);
  }

  return Math.min(1, availableHeight);
}

/** Render a TML node tree to the buffer */
export function renderNodeTree(
  buffer: AnsiBuffer,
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
      // Skip whitespace-only text nodes to avoid overwriting borders
      if (isWhitespaceOnly(node.content)) {
        continue;
      }
      const lines = node.content.split('\n');
      for (const line of lines) {
        if (currentY >= fullContext.y + fullContext.height) break;
        const cropped = cropString(line, fullContext.width);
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
      }
    }
  }
}
