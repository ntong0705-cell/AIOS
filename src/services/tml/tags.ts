/**
 * TML Tag Handlers
 * Implements rendering for Box, Stack, and Ref tags.
 */

import type { AnsiBuffer, AnsiStyle } from './ansi-buffer';
import type { SimulationBuffer } from './simulation-buffer';
import { BORDER_CHARS, type BorderStyle } from '@/schemas/constants';
import { cropString, getStringWidth } from '@/lib/char-utils';
import type { RefRegistry } from './ref-registry';
import type { StyleTracker } from './style-tracker';
import { BaseRenderer } from './base-renderer';

/** Buffer type that accepts both AnsiBuffer and SimulationBuffer */
export type RenderBuffer = AnsiBuffer | SimulationBuffer;

/** TML Tag interface */
export interface TMLTag {
  name: 'Box' | 'Stack' | 'Ref' | 'Color' | 'Effect' | 'Text' | 'List' | 'Input';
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
  registry?: RefRegistry;  // NEW: 用于Ref注册
  tracker?: StyleTracker;  // NEW: 用于样式追踪
  traceId?: string;        // NEW: 用于因果追踪
}

/** Box tag renderer - draws bordered container */
export class BoxRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const borderStyle = (attributes.border as BorderStyle) || 'single';
    const title = attributes.title || '';
    const explicitWidth = attributes.width ? parseInt(attributes.width, 10) : undefined;
    const explicitHeight = attributes.height ? parseInt(attributes.height, 10) : undefined;
    const id = attributes.id || attributes.name;

    // Layout pre-flight: validate dimensions and log any clipping
    const layout = this.validateLayout(
      'Box',
      explicitWidth,
      explicitHeight,
      context.width,
      context.height,
      { x: context.x, y: context.y, id, traceId: context.traceId }
    );

    const { width, height, clipped } = layout;

    // Hard clip check (silent return after logging)
    if (width <= 0 || height <= 0) return;
    if (context.x >= buffer.width || context.y >= buffer.height) {
      // Log buffer overflow as well
      if (!clipped) {
        this.logLayoutClip(
          'Box',
          context.x >= buffer.width ? 'width' : 'height',
          context.x >= buffer.width ? context.x : context.y,
          context.x >= buffer.width ? buffer.width : buffer.height,
          { x: context.x, y: context.y, id, traceId: context.traceId }
        );
      }
      return;
    }

    const chars = BORDER_CHARS[borderStyle] || BORDER_CHARS.single;
    const hasBorder = borderStyle !== 'none';

    // Draw top border with optional title
    if (hasBorder) {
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

      if (hasBorder) {
        buffer.write(context.x, y, chars.vertical, context.style);
        buffer.write(context.x + width - 1, y, chars.vertical, context.style);
      }
    }

    // Draw bottom border
    if (hasBorder && height > 1) {
      const bottomY = context.y + height - 1;
      if (bottomY < buffer.height) {
        const bottomBorder = chars.bottomLeft + chars.horizontal.repeat(Math.max(0, width - 2)) + chars.bottomRight;
        buffer.writeLine(bottomY, bottomBorder, context.x, context.style);
      }
    }

    // Render children in the content area using base class method
    const contentArea = this.calculateContentArea(width, height, hasBorder);
    if (contentArea.width > 0 && contentArea.height > 0) {
      const childContext = this.createChildContext(context, {
        x: context.x + (hasBorder ? 1 : 0),
        y: context.y + (hasBorder ? 1 : 0),
        width: contentArea.width,
        height: contentArea.height,
      });

      this.renderChildren(buffer, children, childContext);
    }
  }

  // Override to use imported functions
  protected override getTagRenderer(name: string): TagRenderer | undefined {
    return getTagRenderer(name);
  }

  protected override calculateTagHeight(tag: TMLTag, availableHeight: number): number {
    return calculateTagHeight(tag, availableHeight);
  }
}

/** Stack tag renderer - row/column layout */
export class StackRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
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
    buffer: RenderBuffer,
    children: TMLNode[],
    context: RenderContext
  ): void {
    let currentX = context.x;
    const gap = 0; // Future: allow gap from attributes

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (currentX >= context.x + context.width) break;

      let childWidth = 0;
      if (child.type === 'tag') {
        const explicitWidth = child.tag.attributes.width ? parseInt(child.tag.attributes.width, 10) : undefined;
        childWidth = explicitWidth || Math.floor((context.x + context.width - currentX) / (children.length - i));
      } else {
        childWidth = Math.min(child.content.length, context.x + context.width - currentX);
      }

      const childContext = this.createChildContext(context, {
        x: currentX,
        width: Math.max(0, childWidth),
      });

      if (child.type === 'tag') {
        const renderer = this.getTagRenderer(child.tag.name);
        if (renderer) {
          renderer.render(buffer, child.tag.attributes, child.tag.children, childContext);
        }
      } else {
        const cropped = cropString(child.content, childWidth);
        buffer.writeLine(context.y, cropped, currentX, context.style);
      }

      currentX += childWidth + gap;
    }
  }

  private renderColumn(
    buffer: RenderBuffer,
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
        height = this.calculateTagHeight(child.tag, remainingHeight - totalHeight);
      } else if (child.type === 'text') {
        height = Math.max(0, this.countContentLines(child.content));
      }

      childHeights.push(height);
      totalHeight += height;
    }

    // Check for height overflow and log if content exceeds available space
    const scaleFactor = this.checkContentOverflow(
      'Stack',
      totalHeight,
      remainingHeight,
      'height',
      { x: context.x, y: context.y, traceId: context.traceId }
    );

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

      const childContext = this.createChildContext(context, {
        y: currentY,
        height: Math.max(0, height),
      });

      if (child.type === 'tag') {
        const renderer = this.getTagRenderer(child.tag.name);
        if (renderer) {
          renderer.render(buffer, child.tag.attributes, child.tag.children, childContext);
        }
      } else if (child.type === 'text') {
        const lines = this.processTextNode(child.content, context.width);
        for (const line of lines) {
          if (currentY >= context.y + context.height) break;
          buffer.writeLine(currentY, line, context.x, context.style);
          currentY++;
        }
        continue;
      }

      currentY += height;
    }
  }

  // Override to use imported functions
  protected override getTagRenderer(name: string): TagRenderer | undefined {
    return getTagRenderer(name);
  }

  protected override calculateTagHeight(tag: TMLTag, availableHeight: number): number {
    return calculateTagHeight(tag, availableHeight);
  }
}

/** Ref tag renderer - reference marker (minimal rendering) */
export class RefRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const id = attributes.id || '';

    // Calculate actual rendered height first
    const actualHeight = this.calculateRenderedHeight(children, context);

    // Register to RefRegistry if available
    if (context.registry && id) {
      context.registry.register(id, {
        id,
        x: context.x,
        y: context.y,
        width: context.width,
        height: actualHeight
      });
    }

    // Render children using base class method
    this.renderChildren(buffer, children, context);
  }

  private calculateRenderedHeight(
    children: TMLNode[],
    context: RenderContext
  ): number {
    let height = 0;

    for (const child of children) {
      if (child.type === 'text') {
        height += Math.max(0, this.countContentLines(child.content));
      } else if (child.type === 'tag') {
        height += this.calculateTagHeight(child.tag, context.height - height);
      }
    }

    return Math.min(height, context.height);
  }

  // Override to use imported functions
  protected override getTagRenderer(name: string): TagRenderer | undefined {
    return getTagRenderer(name);
  }

  protected override calculateTagHeight(tag: TMLTag, availableHeight: number): number {
    return calculateTagHeight(tag, availableHeight);
  }
}

/** Text tag renderer - renders colored/styled text */
export class TextRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const color = attributes.color;
    const bold = attributes.bold === 'true';
    const wrap = (attributes.wrap as 'wrap' | 'truncate' | 'truncate-end') || 'wrap';

    // Merge attributes into style
    const style: AnsiStyle = {
      ...context.style,
      color: color || context.style?.color,
      bold: bold || context.style?.bold,
    };

    // Text tags usually contain a single text node or nested style tags
    // We use the base class renderChildren with the updated style
    this.renderChildren(buffer, children, { ...context, style, wrap } as any);
  }
}

/** List tag renderer - renders a simple vertical list */
export class ListRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const selectedIndex = attributes.selected ? parseInt(attributes.selected, 10) : -1;
    const itemsAttr = attributes.items ? attributes.items.split(',') : [];
    const title = attributes.title;
    
    let currentY = context.y;
    let index = 0;

    // Render title if present
    if (title && currentY < context.y + context.height) {
      const titleStyle = { ...context.style, bold: true, color: 'yellow' as any };
      const titleLines = this.processTextNode(`[ ${title} ]`, context.width);
      for (const line of titleLines) {
        if (currentY >= context.y + context.height) break;
        buffer.writeLine(currentY, line, context.x, titleStyle);
        currentY++;
      }
    }

    // Helper to render a list item
    const renderItem = (content: string, isSelected: boolean) => {
      if (currentY >= context.y + context.height) return;
      const prefix = isSelected ? '> ' : '  ';
      const style = isSelected ? { ...context.style, bold: true, color: 'cyan' as any } : context.style;
      const lines = this.processTextNode(prefix + content, context.width);
      for (const line of lines) {
        if (currentY >= context.y + context.height) break;
        buffer.writeLine(currentY, line, context.x, style);
        currentY++;
      }
    };

    // Render items from attribute
    for (const item of itemsAttr) {
      renderItem(item.trim(), index === selectedIndex);
      index++;
    }

    // Render children
    for (const child of children) {
      if (currentY >= context.y + context.height) break;

      const isSelected = index === selectedIndex;
      const prefix = isSelected ? '> ' : '  ';
      const style = isSelected ? { ...context.style, bold: true, color: 'cyan' } : context.style;

      if (child.type === 'text') {
        renderItem(child.content, isSelected);
      } else {
        // Tag in list? Render it with indentation
        const childContext = this.createChildContext(context, {
          x: context.x + 2,
          y: currentY,
          height: 1,
          style
        });
        this.renderChildren(buffer, [child], childContext);
        currentY++;
      }
      index++;
    }
  }
}

/** Input tag renderer - renders a styled input field */
export class InputRenderer extends BaseRenderer {
  render(
    buffer: RenderBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void {
    const placeholder = attributes.placeholder || '';
    const value = attributes.value || '';
    const focused = attributes.focused === 'true';
    const label = attributes.label ? attributes.label + ': ' : '';

    const displayText = value || placeholder;
    const inputStyle = focused ? { ...context.style, color: 'green', bold: true } : { ...context.style, color: 'gray' };
    
    const fullText = `${label}[ ${displayText} ]`;
    const cropped = cropString(fullText, context.width);
    
    buffer.writeLine(context.y, cropped, context.x, inputStyle);
    
    // If focused, draw a tiny cursor if space allows
    if (focused && getStringWidth(cropped) < context.width) {
      // Logic for cursor placement could go here
    }
  }
}

/** Registry of tag renderers */
const tagRenderers: Record<string, TagRenderer> = {
  Box: new BoxRenderer(),
  Stack: new StackRenderer(),
  Ref: new RefRenderer(),
  Text: new TextRenderer(),
  List: new ListRenderer(),
  Input: new InputRenderer(),
};

/** Get a tag renderer by name */
export function getTagRenderer(name: string): TagRenderer | undefined {
  return tagRenderers[name];
}

/** Register a custom tag renderer */
export function registerTagRenderer(name: string, renderer: TagRenderer): void {
  tagRenderers[name] = renderer;
}

/** Calculate the actual height used by a tag based on its children */
export function calculateTagHeight(tag: TMLTag, availableHeight: number): number {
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
        contentLines += calculateTagHeight(child.tag, availableHeight - contentLines);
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
          const lines = child.content.split('\n').filter(line => line.trim());
          totalHeight += lines.length;
        }
      }
      return Math.min(Math.max(totalHeight, 1), availableHeight);
    } else {
      // Row direction - height is max of children
      let maxHeight = 0;
      for (const child of tag.children) {
        let childHeight = 0;
        if (child.type === 'tag') {
          childHeight = calculateTagHeight(child.tag, availableHeight);
        } else if (child.type === 'text') {
          childHeight = child.content.split('\n').filter(line => line.trim()).length;
        }
        maxHeight = Math.max(maxHeight, childHeight);
      }
      return Math.min(Math.max(maxHeight, 1), availableHeight);
    }
  }

  // Text tags take as many lines as their children
  if (tag.name === 'Text') {
    let height = 0;
    for (const child of tag.children) {
      if (child.type === 'text') {
        height += child.content.split('\n').filter(line => line.trim()).length;
      } else if (child.type === 'tag') {
        height += calculateTagHeight(child.tag, availableHeight - height);
      }
    }
    return Math.min(Math.max(height, 1), availableHeight);
  }

  // List tags take 1 line per item + 1 line for title if present
  if (tag.name === 'List') {
    const itemsAttrCount = tag.attributes.items ? tag.attributes.items.split(',').length : 0;
    const hasTitle = !!tag.attributes.title;
    const totalItems = itemsAttrCount + tag.children.length + (hasTitle ? 1 : 0);
    return Math.min(Math.max(totalItems, 1), availableHeight);
  }

  // Input tags are always 1 line
  if (tag.name === 'Input') {
    return 1;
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
      // Only skip nodes that are purely whitespace (e.g. formatting newlines)
      // BUT preserve nodes that contain spaces for alignment
      if (/^\s*$/.test(node.content) && !node.content.includes(' ')) {
        continue;
      }

      const lines = node.content.split('\n');
      for (const line of lines) {
        if (currentY >= fullContext.y + fullContext.height) break;
        // Do not trim the line content itself to preserve indentation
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
