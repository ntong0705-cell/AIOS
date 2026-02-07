/**
 * TML Base Renderer
 *
 * Abstract base class for all TML tag renderers.
 * Provides common rendering utilities and eliminates code duplication
 * across BoxRenderer, StackRenderer, RefRenderer, ColorRenderer, and EffectRenderer.
 */

import type { AnsiBuffer, AnsiStyle } from './ansi-buffer';
import type { TMLNode, RenderContext, TMLTag } from './tags';
import { cropString } from '../renderer/utils/text';

/**
 * Tag renderer interface - implemented by all renderers
 */
export interface TagRenderer {
  render(
    buffer: AnsiBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void;
}

/**
 * Abstract base class providing common rendering functionality.
 *
 * @example
 * ```typescript
 * class MyRenderer extends BaseRenderer {
 *   render(buffer, attrs, children, context) {
 *     // ... custom logic
 *     this.renderChildren(buffer, children, childContext);
 *   }
 * }
 * ```
 */
export abstract class BaseRenderer implements TagRenderer {
  /**
   * Main render entry point - must be implemented by subclasses
   */
  abstract render(
    buffer: AnsiBuffer,
    attributes: Record<string, string>,
    children: TMLNode[],
    context: RenderContext
  ): void;

  /**
   * Render children with automatic bounds checking and Y-position tracking.
   * This is the core rendering loop used by all renderers.
   *
   * @param buffer - The ANSI buffer to write to
   * @param children - Child nodes to render
   * @param context - Current render context
   * @returns Final Y position and count of rendered items
   */
  protected renderChildren(
    buffer: AnsiBuffer,
    children: TMLNode[],
    context: RenderContext
  ): { finalY: number; renderedCount: number } {
    let currentY = context.y;
    let renderedCount = 0;

    for (const child of children) {
      if (currentY >= context.y + context.height) break;

      if (child.type === 'text') {
        const lines = this.processTextNode(child.content, context.width);
        for (const line of lines) {
          if (currentY >= context.y + context.height) break;
          buffer.writeLine(currentY, line, context.x, context.style);
          currentY++;
        }
        renderedCount += lines.length;
      } else if (child.type === 'tag') {
        const renderer = this.getTagRenderer(child.tag.name);
        if (renderer) {
          const tagHeight = this.calculateTagHeight(child.tag, context.y + context.height - currentY);
          renderer.render(buffer, child.tag.attributes, child.tag.children, {
            ...context,
            y: currentY,
            height: tagHeight,
          });
          currentY += tagHeight;
          renderedCount++;
        }
      }
    }

    return { finalY: currentY, renderedCount };
  }

  /**
   * Process a text node: filter whitespace, split by newlines, crop to width.
   *
   * @param content - Raw text content
   * @param maxWidth - Maximum width constraint
   * @returns Array of processed lines
   */
  protected processTextNode(content: string, maxWidth: number): string[] {
    if (this.isWhitespaceOnly(content)) {
      return [];
    }
    return content.split('\n').map(line => cropString(line, maxWidth));
  }

  /**
   * Create a child context with inherited style.
   *
   * @param parentContext - Parent render context
   * @param overrides - Properties to override
   * @returns New render context with merged style
   */
  protected createChildContext(
    parentContext: RenderContext,
    overrides: Partial<RenderContext>
  ): RenderContext {
    return {
      ...parentContext,
      ...overrides,
      style: { ...parentContext.style, ...overrides.style },
    };
  }

  /**
   * Check if content is whitespace-only.
   *
   * @param content - Text content to check
   * @returns True if only whitespace
   */
  protected isWhitespaceOnly(content: string): boolean {
    return /^\s*$/.test(content);
  }

  /**
   * Calculate content area dimensions accounting for borders.
   *
   * @param outerWidth - Total width including borders
   * @param outerHeight - Total height including borders
   * @param hasBorder - Whether borders are present
   * @returns Content area dimensions
   */
  protected calculateContentArea(
    outerWidth: number,
    outerHeight: number,
    hasBorder: boolean
  ): { width: number; height: number } {
    const borderAdjustment = hasBorder ? 2 : 0;
    return {
      width: Math.max(0, outerWidth - borderAdjustment),
      height: Math.max(0, outerHeight - borderAdjustment),
    };
  }

  /**
   * Count non-empty lines in text content.
   *
   * @param content - Text content
   * @returns Number of non-empty lines
   */
  protected countContentLines(content: string): number {
    return content.split('\n').filter(line => !this.isWhitespaceOnly(line)).length;
  }

  /**
   * Get a tag renderer by name.
   * Override point for testing or custom renderer resolution.
   * Default implementation returns undefined - subclasses should override.
   */
  protected getTagRenderer(name: string): TagRenderer | undefined {
    return undefined;
  }

  /**
   * Calculate tag height for layout.
   * Override point for custom height calculation.
   * Default implementation returns 1 - subclasses should override.
   */
  protected calculateTagHeight(_tag: TMLTag, _availableHeight: number): number {
    return 1;
  }
}
