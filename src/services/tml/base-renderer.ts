/**
 * TML Base Renderer
 *
 * Abstract base class for all TML tag renderers.
 * Provides common rendering utilities and eliminates code duplication
 * across BoxRenderer, StackRenderer, RefRenderer, ColorRenderer, and EffectRenderer.
 */

import type { AnsiBuffer, AnsiStyle } from './ansi-buffer';
import type { TMLNode, RenderContext, TMLTag, RenderBuffer } from './tags';
import { cropString, getStringWidth } from '@/lib/char-utils';
import { getTMLDiagnostics } from './diagnostics-sink';

/**
 * Tag renderer interface - implemented by all renderers
 */
export interface TagRenderer {
  render(
    buffer: RenderBuffer,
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
    buffer: RenderBuffer,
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
    buffer: RenderBuffer,
    children: TMLNode[],
    context: RenderContext
  ): { finalY: number; renderedCount: number } {
    let currentY = Math.floor(context.y);
    let renderedCount = 0;
    const maxY = Math.ceil(context.y + context.height);

    for (const child of children) {
      if (currentY >= maxY) break;

      if (child.type === 'text') {
        const lines = this.processTextNode(child.content, context.width, context.align);
        for (const line of lines) {
          if (currentY >= maxY) break;
          buffer.writeLine(currentY, line, Math.floor(context.x), context.style);
          currentY++;
        }
        renderedCount += lines.length;
      } else if (child.type === 'tag') {
        const renderer = this.getTagRenderer(child.tag.name);
        if (renderer) {
          const availableForTag = Math.max(0, maxY - currentY);
          const tagHeight = this.calculateTagHeight(child.tag, availableForTag);
          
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
   * @param align - Text alignment (left, center, right)
   * @returns Array of processed lines
   */
  protected processTextNode(content: string, maxWidth: number, align: string = 'left'): string[] {
    if (!content) return [];
    
    // Split by newline
    let lines = content.split('\n');
    
    // Trim leading and trailing empty/whitespace-only lines that often come from TML formatting
    // but keep internal empty lines
    while (lines.length > 0 && /^\s*$/.test(lines[0])) {
      lines.shift();
    }
    while (lines.length > 0 && /^\s*$/.test(lines[lines.length - 1])) {
      lines.pop();
    }

    if (lines.length === 0) return [];
    
    return lines.map(line => {
      // Crop first to respect the physical boundary
      const cropped = cropString(line, maxWidth);
      const width = getStringWidth(cropped);
      
      if (width >= maxWidth || align === 'left') {
        return cropped;
      }
      
      const space = maxWidth - width;
      if (align === 'center') {
        const left = Math.floor(space / 2);
        const right = space - left;
        return ' '.repeat(left) + cropped + ' '.repeat(right);
      } else if (align === 'right') {
        return ' '.repeat(space) + cropped;
      }
      
      return cropped;
    });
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

  // ==========================================
  // Layout Pre-flight and Diagnostics
  // ==========================================

  /**
   * Log a TML_CLIP event when layout constraints are violated.
   * This makes silent truncation visible to the diagnostic system.
   *
   * @param component - Component name (e.g., 'Box', 'Stack')
   * @param dimension - Which dimension ('width' or 'height')
   * @param requested - The requested size
   * @param available - The available size
   * @param context - Optional position context for debugging
   */
  protected logLayoutClip(
    component: string,
    dimension: 'width' | 'height',
    requested: number,
    available: number,
    context?: { x?: number; y?: number; id?: string; traceId?: string }
  ): void {
    if (requested <= available) return; // No clipping needed

    const id = context?.id ? `'${context.id}' ` : '';
    const message = `${component} ${id}${dimension} overflow: ${requested}/${available}`;

    getTMLDiagnostics().logEvent(
      'TML_CLIP',
      message,
      'WARN',
      {
        component,
        dimension,
        requested,
        available,
        overflow: requested - available,
        x: context?.x,
        y: context?.y,
        id: context?.id,
        traceId: context?.traceId,
        causality: context?.traceId
          ? `ToolCall:UPDATE_UI -> TML_CLIP at (${context?.y ?? 0},${context?.x ?? 0})`
          : undefined,
        impact: `Partial visibility of ${component.toLowerCase()}`,
      }
    );
  }

  /**
   * Validate layout dimensions and log any clipping that will occur.
   * Call this at the start of render() to make truncation visible.
   *
   * @param component - Component name
   * @param requestedWidth - Explicitly requested width (undefined = auto)
   * @param requestedHeight - Explicitly requested height (undefined = auto)
   * @param availableWidth - Available width from context
   * @param availableHeight - Available height from context
   * @param context - Optional position context
   * @returns The actual dimensions after clipping
   */
  protected validateLayout(
    component: string,
    requestedWidth: number | undefined,
    requestedHeight: number | undefined,
    availableWidth: number,
    availableHeight: number,
    context?: { x?: number; y?: number; id?: string; traceId?: string }
  ): { width: number; height: number; clipped: boolean } {
    let clipped = false;

    // Check width overflow
    if (requestedWidth !== undefined && requestedWidth > availableWidth) {
      this.logLayoutClip(component, 'width', requestedWidth, availableWidth, context);
      clipped = true;
    }

    // Check height overflow
    if (requestedHeight !== undefined && requestedHeight > availableHeight) {
      this.logLayoutClip(component, 'height', requestedHeight, availableHeight, context);
      clipped = true;
    }

    // Calculate actual dimensions (clamped to available space)
    const width = Math.min(requestedWidth ?? availableWidth, availableWidth);
    const height = Math.min(requestedHeight ?? availableHeight, availableHeight);

    return { width, height, clipped };
  }

  /**
   * Check if content will overflow and log warnings.
   * Use this for Stack row/column layout calculations.
   *
   * @param component - Component name
   * @param totalContentSize - Total size of all children
   * @param availableSize - Available space
   * @param dimension - 'width' or 'height'
   * @param context - Optional position context
   * @returns Scale factor (1.0 if no overflow, <1.0 if scaled down)
   */
  protected checkContentOverflow(
    component: string,
    totalContentSize: number,
    availableSize: number,
    dimension: 'width' | 'height',
    context?: { x?: number; y?: number; traceId?: string }
  ): number {
    if (totalContentSize > availableSize) {
      this.logLayoutClip(
        component,
        dimension,
        totalContentSize,
        availableSize,
        context
      );
      return availableSize / totalContentSize;
    }
    return 1.0;
  }
}
