/**
 * Server-Safe Renderer
 *
 * A simplified renderer that works in server contexts (API routes).
 * Does not use Ink/React, instead generates ANSI strings directly.
 *
 * This is used by the KernelBridge in server environments where React
 * context is not available.
 */

import type { IRenderer, IUIState, IVirtualNode, IBox, IText } from '../protocol/core';
import {
  BORDER_CHARS,
  getStringWidth,
  cropString,
  wrapText,
  padToWidth,
  type BorderStyle,
} from '../renderer/utils';

// ==========================================
// Configuration
// ==========================================

interface ServerRendererConfig {
  width: number;
  height: number;
}

const STANDARD_TERMINAL: ServerRendererConfig = {
  width: 80,
  height: 24,
};

const MINI_TERMINAL: ServerRendererConfig = {
  width: 30,
  height: 20,
};

// ==========================================
// ANSI Color Codes
// ==========================================

const ANSI_COLORS: Record<string, string> = {
  black: '\u001b[30m',
  red: '\u001b[31m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  blue: '\u001b[34m',
  magenta: '\u001b[35m',
  cyan: '\u001b[36m',
  white: '\u001b[37m',
  gray: '\u001b[90m',
  grey: '\u001b[90m',
  brightRed: '\u001b[91m',
  brightGreen: '\u001b[92m',
  brightYellow: '\u001b[93m',
  brightBlue: '\u001b[94m',
  brightMagenta: '\u001b[95m',
  brightCyan: '\u001b[96m',
  brightWhite: '\u001b[97m',
};

const ANSI_RESET = '\u001b[0m';
const ANSI_BOLD = '\u001b[1m';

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

    // Ensure we have exactly height lines
    while (lines.length < this.config.height) {
      lines.push(' '.repeat(this.config.width));
    }

    // Crop to exactly height lines
    const croppedLines = lines.slice(0, this.config.height);

    // Ensure each line is exactly width characters
    const finalLines = croppedLines.map((line) => {
      const lineWidth = getStringWidth(line);
      if (lineWidth < this.config.width) {
        return line + ' '.repeat(this.config.width - lineWidth);
      }
      if (lineWidth > this.config.width) {
        return cropString(line, this.config.width);
      }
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

    const chars = BORDER_CHARS[borderStyle];
    const innerWidth = Math.max(0, width - 2 - padding * 2); // Account for borders and padding
    const innerHeight = Math.max(0, height - 2 - padding * 2);

    const lines: string[] = [];

    // Top border
    const topBorder = this.colorize(
      title ? this.createTitleBar(width, borderStyle, title) : chars.topLeft + chars.horizontal.repeat(width - 2) + chars.topRight,
      borderColor
    );
    lines.push(topBorder);

    // Padding top
    for (let i = 0; i < padding; i++) {
      lines.push(this.colorize(chars.vertical, borderColor) + ' '.repeat(width - 2) + this.colorize(chars.vertical, borderColor));
    }

    // Content area
    const contentLines = this.renderChildren(children, innerWidth, innerHeight, flexDirection);

    for (const contentLine of contentLines) {
      const paddedLine = ' '.repeat(padding) + contentLine + ' '.repeat(Math.max(0, innerWidth - getStringWidth(contentLine))) + ' '.repeat(padding);
      lines.push(this.colorize(chars.vertical, borderColor) + paddedLine + this.colorize(chars.vertical, borderColor));
    }

    // Fill remaining height
    while (lines.length < height - 1 - padding) {
      lines.push(this.colorize(chars.vertical, borderColor) + ' '.repeat(width - 2) + this.colorize(chars.vertical, borderColor));
    }

    // Padding bottom
    for (let i = 0; i < padding; i++) {
      if (lines.length < height - 1) {
        lines.push(this.colorize(chars.vertical, borderColor) + ' '.repeat(width - 2) + this.colorize(chars.vertical, borderColor));
      }
    }

    // Bottom border
    if (lines.length < height) {
      lines.push(this.colorize(chars.bottomLeft + chars.horizontal.repeat(width - 2) + chars.bottomRight, borderColor));
    }

    return lines;
  }

  /**
   * Render text component.
   */
  private renderText(node: IText, maxWidth: number): string[] {
    const { props } = node;
    let content = props.content ?? '';
    const color = props.color;
    const bold = props.bold;
    const wrap = props.wrap ?? 'wrap';

    let lines: string[];

    if (wrap === 'truncate') {
      lines = [cropString(content, maxWidth)];
    } else if (wrap === 'truncate-end') {
      const textWidth = getStringWidth(content);
      if (textWidth > maxWidth) {
        lines = ['...' + cropString(content.slice(-(maxWidth - 3)), maxWidth - 3)];
      } else {
        lines = [content];
      }
    } else {
      lines = wrapText(content, maxWidth);
    }

    // Apply color and bold
    return lines.map((line) => {
      let result = line;
      if (bold) {
        result = ANSI_BOLD + result + ANSI_RESET;
      }
      if (color && ANSI_COLORS[color]) {
        result = ANSI_COLORS[color] + result + ANSI_RESET;
      }
      return result;
    });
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
  private createTitleBar(width: number, style: BorderStyle, title: string): string {
    const chars = BORDER_CHARS[style];
    const maxTitleWidth = Math.max(0, width - 4); // Account for borders and spaces
    const displayTitle = cropString(title, maxTitleWidth);
    const paddedTitle = padToWidth(displayTitle, maxTitleWidth, 'center');

    return chars.topLeft + ' ' + paddedTitle + ' ' + chars.topRight;
  }

  /**
   * Apply color to text using ANSI codes.
   */
  private colorize(text: string, color?: string): string {
    if (!color || !ANSI_COLORS[color]) {
      return text;
    }
    return ANSI_COLORS[color] + text + ANSI_RESET;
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
