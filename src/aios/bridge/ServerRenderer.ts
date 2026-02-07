/**
 * Server-Safe Renderer
 *
 * A simplified renderer that works in server contexts (API routes).
 * Does not use Ink/React, instead generates ANSI strings directly.
 *
 * This is used by the KernelBridge in server environments where React
 * context is not available.
 */

import type { IRenderer, IUIState, IVirtualNode, IBox, IText } from '../protocol';
import {
  getStringWidth,
  cropString,
  wrapText,
  padToWidth,
} from '../renderer/utils';
import { BORDER_CHARS, type BorderStyle } from '../protocol';

// Extended border chars including 'classic' style for backward compatibility
const EXTENDED_BORDER_CHARS = {
  ...BORDER_CHARS,
  classic: {
    topLeft: '+',
    topRight: '+',
    bottomLeft: '+',
    bottomRight: '+',
    horizontal: '-',
    vertical: '|',
  },
} as const;

import type { ServerRendererConfig } from './types';
import { STANDARD_TERMINAL, MINI_TERMINAL } from './config';
import { ANSI_COLORS, ANSI_RESET, ANSI_BOLD } from './ansi';

type ExtendedBorderStyle = BorderStyle | 'classic';

// ==========================================
// Server Renderer Implementation
// ==========================================

/**
 * Server-safe renderer that generates ANSI strings without React/Ink.
 */
export class ServerRenderer implements IRenderer {
  private config: ServerRendererConfig;

  constructor(config: Partial<ServerRendererConfig> = {}) {
    this.config = {
      ...STANDARD_TERMINAL,
      ...config,
    };
  }

  /**
   * Render a UI state to an ANSI string.
   */
  render(state: IUIState): string {
    const lines = this.renderNode(state.root, this.config.width, this.config.height);

    // Pad lines to exactly height lines
    const paddedLines = [
      ...lines,
      ...Array(Math.max(0, this.config.height - lines.length)).fill(' '.repeat(this.config.width)),
    ].slice(0, this.config.height);

    // Ensure each line is exactly width characters
    const finalLines = paddedLines.map((line) => {
      const lineWidth = getStringWidth(line);
      if (lineWidth < this.config.width) return line + ' '.repeat(this.config.width - lineWidth);
      if (lineWidth > this.config.width) return cropString(line, this.config.width);
      return line;
    });

    return finalLines.join('\n') + '\n';
  }

  /**
   * Get the configured dimensions.
   */
  getDimensions(): { width: number; height: number } {
    return {
      width: this.config.width,
      height: this.config.height,
    };
  }

  // ==========================================
  // Private Rendering Methods
  // ==========================================

  /**
   * Render a node based on its type.
   */
  private renderNode(node: IVirtualNode, width: number, height: number): string[] {
    switch (node.type) {
      case 'box':
        return this.renderBox(node as IBox, width, height);
      case 'text':
        return this.renderText(node as IText, width);
      default:
        return [`[Unknown node type: ${(node as any).type}]`];
    }
  }

  /**
   * Render a box component with borders.
   */
  private renderBox(node: IBox, width: number, height: number): string[] {
    const { props, children = [] } = node;
    const borderStyle = props.borderStyle ?? 'single';
    const borderColor = props.borderColor;
    const title = props.title;
    const padding = props.padding ?? 0;
    const flexDirection = props.flexDirection ?? 'column';

    const chars = EXTENDED_BORDER_CHARS[borderStyle as ExtendedBorderStyle];
    const innerWidth = Math.max(0, width - 2 - padding * 2); // Account for borders and padding
    const innerHeight = Math.max(0, height - 2 - padding * 2);

    const lines: string[] = [];

    // Top border
    const topBorderContent = title
      ? this.createTitleBar(width, borderStyle, title)
      : chars.topLeft + chars.horizontal.repeat(width - 2) + chars.topRight;
    lines.push(this.colorizeBorder(topBorderContent, borderColor));

    // Padding top
    const emptyLine = this.borderLine(' '.repeat(width - 2), chars.vertical, borderColor);
    for (let i = 0; i < padding; i++) {
      lines.push(emptyLine);
    }

    // Content area
    const contentLines = this.renderChildren(children, innerWidth, innerHeight, flexDirection);

    for (const contentLine of contentLines) {
      const paddedLine = ' '.repeat(padding) + contentLine + ' '.repeat(Math.max(0, innerWidth - getStringWidth(contentLine))) + ' '.repeat(padding);
      lines.push(this.borderLine(paddedLine, chars.vertical, borderColor));
    }

    // Fill remaining height and padding bottom
    const remainingLines = height - 1 - lines.length;
    for (let i = 0; i < remainingLines; i++) {
      lines.push(emptyLine);
    }

    // Bottom border
    if (lines.length < height) {
      lines.push(this.colorizeBorder(chars.bottomLeft + chars.horizontal.repeat(width - 2) + chars.bottomRight, borderColor));
    }

    return lines;
  }

  /**
   * Render text component.
   */
  private renderText(node: IText, maxWidth: number): string[] {
    const { props } = node;
    const content = props.content ?? '';
    const { color, bold } = props;
    const wrap = props.wrap ?? 'wrap';

    const lines = this.wrapContent(content, maxWidth, wrap);

    // Apply color and bold
    return lines.map((line) => {
      const withBold = bold ? ANSI_BOLD + line + ANSI_RESET : line;
      return color && ANSI_COLORS[color] ? ANSI_COLORS[color] + withBold + ANSI_RESET : withBold;
    });
  }

  /**
   * Wrap content based on wrap mode.
   */
  private wrapContent(content: string, maxWidth: number, wrap: string): string[] {
    switch (wrap) {
      case 'truncate':
        return [cropString(content, maxWidth)];
      case 'truncate-end': {
        const textWidth = getStringWidth(content);
        return textWidth > maxWidth
          ? ['...' + cropString(content.slice(-(maxWidth - 3)), maxWidth - 3)]
          : [content];
      }
      default:
        return wrapText(content, maxWidth);
    }
  }

  /**
   * Render children components.
   */
  private renderChildren(
    children: IVirtualNode[],
    width: number,
    height: number,
    flexDirection: 'row' | 'column'
  ): string[] {
    if (children.length === 0) {
      return [];
    }

    if (flexDirection === 'column') {
      // Stack children vertically
      const lines: string[] = [];
      for (const child of children) {
        const childLines = this.renderNode(child, width, height);
        lines.push(...childLines);
        if (lines.length >= height) {
          break;
        }
      }
      return lines.slice(0, height);
    } else {
      // Place children side by side (row)
      // For simplicity, divide width equally among children
      const childWidth = Math.floor(width / children.length);
      const allLines: string[][] = [];
      let maxLines = 0;

      for (const child of children) {
        const childLines = this.renderNode(child, childWidth, height);
        allLines.push(childLines);
        maxLines = Math.max(maxLines, childLines.length);
      }

      // Combine lines side by side
      const result: string[] = [];
      for (let i = 0; i < Math.min(maxLines, height); i++) {
        let combinedLine = '';
        for (let j = 0; j < allLines.length; j++) {
          const line = allLines[j][i] ?? ' '.repeat(childWidth);
          combinedLine += padToWidth(line, childWidth, 'left');
        }
        result.push(combinedLine.slice(0, width));
      }

      return result;
    }
  }

  /**
   * Create a title bar with centered title.
   */
  private createTitleBar(width: number, style: ExtendedBorderStyle, title: string): string {
    const chars = EXTENDED_BORDER_CHARS[style];
    const maxTitleWidth = Math.max(0, width - 4); // Account for borders and spaces
    const displayTitle = cropString(title, maxTitleWidth);
    const paddedTitle = padToWidth(displayTitle, maxTitleWidth, 'center');

    return chars.topLeft + ' ' + paddedTitle + ' ' + chars.topRight;
  }

  /**
   * Apply border color to text using ANSI codes.
   */
  private colorizeBorder(text: string, color?: string): string {
    return color && ANSI_COLORS[color] ? ANSI_COLORS[color] + text + ANSI_RESET : text;
  }

  /**
   * Create a line with vertical borders.
   */
  private borderLine(content: string, verticalChar: string, borderColor?: string): string {
    const border = this.colorizeBorder(verticalChar, borderColor);
    return border + content + border;
  }
}

// ==========================================
// Factory Functions
// ==========================================

/**
 * Create a standard server renderer (80x24).
 */
export function createServerRenderer(): ServerRenderer {
  return new ServerRenderer(STANDARD_TERMINAL);
}

/**
 * Create a mini server renderer (30x20).
 */
export function createMiniServerRenderer(): ServerRenderer {
  return new ServerRenderer(MINI_TERMINAL);
}
