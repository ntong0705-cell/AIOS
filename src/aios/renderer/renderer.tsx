/**
 * AIOS Renderer
 * Main renderer implementation for converting UI state to terminal output.
 */

import type { IUIState, IBox, IText, ISession, IRenderer } from '../protocol/core';

// Terminal dimension presets
export const STANDARD_TERMINAL = { width: 80, height: 24 };
export const MINI_TERMINAL = { width: 30, height: 20 };
export const MINIMAL_TERMINAL = { width: 30, height: 20 };

interface AIOSRendererConfig {
  width?: number;
  height?: number;
  session?: ISession;
  compact?: boolean;
}

export class AIOSRenderer implements IRenderer {
  private width: number;
  private height: number;
  private session?: ISession;
  private compact: boolean;

  constructor(config: AIOSRendererConfig = {}) {
    this.width = config.width || MINIMAL_TERMINAL.width;
    this.height = config.height || MINIMAL_TERMINAL.height;
    this.session = config.session;
    this.compact = config.compact ?? true;
  }

  getDimensions(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  setSession(session: ISession): void {
    this.session = session;
  }

  withConfig(config: Partial<AIOSRendererConfig>): AIOSRenderer {
    return new AIOSRenderer({
      width: config.width ?? this.width,
      height: config.height ?? this.height,
      session: config.session ?? this.session,
      compact: config.compact ?? this.compact,
    });
  }

  render(state: IUIState): string {
    // Validate state
    if (!state.root || !state.root.type) {
      throw new Error('Invalid UI state: missing root node');
    }

    // Check for glitch effects based on session metabolism
    const shouldApplyGlitch = this.shouldApplyGlitch();

    // Render the root node
    let output = this.renderNode(state.root);

    // Apply glitch effect if needed
    if (shouldApplyGlitch) {
      output = this.applyGlitch(output);
    }

    // Crop to terminal dimensions
    output = this.cropToDimensions(output);

    return output;
  }

  private renderNode(node: any): string {
    if (!node || !node.type) {
      throw new Error('Invalid node: missing type');
    }

    switch (node.type) {
      case 'text':
        return this.renderTextNode(node as IText);
      case 'box':
        return this.renderBoxNode(node as IBox);
      default:
        throw new Error(`Unknown node type: ${node.type}`);
    }
  }

  private renderTextNode(node: IText): string {
    const { content, color, bold } = node.props;

    if (!content && content !== '') {
      throw new Error('Text node missing content');
    }

    let output = content;

    // Add ANSI color codes if specified
    if (color || bold) {
      // Simplified - real implementation would use chalk or similar
      output = this.applyAnsiStyles(output, { color, bold });
    }

    return output;
  }

  private renderBoxNode(node: IBox): string {
    const {
      borderStyle = this.compact ? 'classic' : 'single',
      width: nodeWidth,
      height: nodeHeight,
      title,
      padding = 0,
    } = node.props;

    // children is on the node, not in props
    const children = node.children || [];

    const width = (nodeWidth as number) || this.width;
    const height = nodeHeight as number | undefined;

    // Border characters
    const chars = this.getBorderChars(borderStyle);

    const lines: string[] = [];

    // Top border
    if (title) {
      const titleStr = ` ${title} `;
      const sideWidth = Math.max(0, Math.floor((width - 2 - titleStr.length) / 2));
      const leftPad = chars.h.repeat(sideWidth);
      const rightPad = chars.h.repeat(Math.max(0, width - 2 - titleStr.length - sideWidth));
      lines.push(chars.tl + leftPad + titleStr + rightPad + chars.tr);
    } else {
      lines.push(chars.tl + chars.h.repeat(Math.max(0, width - 2)) + chars.tr);
    }

    // Collect all content lines from children first
    const innerWidth = Math.max(0, width - 2 - padding * 2);
    const contentLines: string[] = [];

    for (const child of children) {
      if (child.type === 'text') {
        const textContent = (child as IText).props.content;
        // Handle multiline text
        const textLines = textContent.split('\n');
        for (const line of textLines) {
          if (line.length > innerWidth) {
            contentLines.push(line.slice(0, innerWidth - 1) + '…');
          } else {
            contentLines.push(line.padEnd(innerWidth, ' '));
          }
        }
      } else if (child.type === 'box') {
        // Recursively render nested box and include full output (with borders)
        const nestedBox = this.renderBoxNode(child as IBox);
        const nestedLines = nestedBox.split('\n');
        for (const line of nestedLines) {
          // Truncate or pad to innerWidth
          const padded = line.length > innerWidth ? line.slice(0, innerWidth) : line.padEnd(innerWidth, ' ');
          contentLines.push(padded);
        }
      }
    }

    // Content area height - use explicit height or actual content lines
    const actualContentHeight = contentLines.length;
    const contentHeight = height ? Math.max(height - 2, actualContentHeight) : Math.max(1, actualContentHeight);

    // Fill content area
    for (let i = 0; i < contentHeight; i++) {
      let content = '';
      if (i < contentLines.length) {
        content = contentLines[i];
      } else {
        content = ' '.repeat(innerWidth);
      }

      const paddingStr = ' '.repeat(padding);
      lines.push(chars.v + paddingStr + content + paddingStr + chars.v);
    }

    // Bottom border
    lines.push(chars.bl + chars.h.repeat(Math.max(0, width - 2)) + chars.br);

    return lines.join('\n');
  }

  private getBorderChars(style: string) {
    const styles: Record<string, any> = {
      single: { tl: '┌', tr: '┐', bl: '└', br: '┘', h: '─', v: '│' },
      double: { tl: '╔', tr: '╗', bl: '╚', br: '╝', h: '═', v: '║' },
      round: { tl: '╭', tr: '╮', bl: '╰', br: '╯', h: '─', v: '│' },
      classic: { tl: '+', tr: '+', bl: '+', br: '+', h: '-', v: '|' },
    };
    return styles[style] || styles.single;
  }

  private applyAnsiStyles(text: string, styles: { color?: string; bold?: boolean }): string {
    // Simplified ANSI code application
    let output = text;
    if (styles.bold) {
      output = `\u001b[1m${output}\u001b[0m`;
    }
    if (styles.color) {
      const colorCodes: Record<string, number> = {
        red: 31,
        green: 32,
        yellow: 33,
        blue: 34,
        magenta: 35,
        cyan: 36,
        white: 37,
      };
      const code = colorCodes[styles.color];
      if (code) {
        output = `\u001b[${code}m${output}\u001b[0m`;
      }
    }
    return output;
  }

  private shouldApplyGlitch(): boolean {
    if (!this.session) return false;
    const { metabolism } = this.session;
    return metabolism.heat > 80 || metabolism.energy < 20;
  }

  private applyGlitch(output: string): string {
    const glitchChars = ['░', '▒', '▓', '█'];
    const lines = output.split('\n');

    return lines.map(line => {
      const chars = line.split('');
      // Only apply 1-2 glitches per line to preserve most content
      const numGlitches = Math.floor(Math.random() * 2) + 1;

      for (let i = 0; i < numGlitches; i++) {
        const pos = Math.floor(Math.random() * chars.length);
        // Only glitch non-whitespace, non-ANSI characters
        if (chars[pos] &&
            chars[pos] !== '\n' &&
            chars[pos] !== '\u001b' &&
            chars[pos] !== ' ' &&
            chars[pos] !== '+' &&
            chars[pos] !== '-' &&
            chars[pos] !== '|') {
          chars[pos] = glitchChars[Math.floor(Math.random() * glitchChars.length)];
        }
      }

      return chars.join('');
    }).join('\n');
  }

  private cropToDimensions(output: string): string {
    const lines = output.split('\n');
    const croppedLines: string[] = [];

    for (let i = 0; i < this.height; i++) {
      if (i < lines.length) {
        // Crop or pad each line to width
        let line = lines[i];
        if (line.length > this.width) {
          line = line.slice(0, this.width);
        } else {
          line = line.padEnd(this.width, ' ');
        }
        croppedLines.push(line);
      } else {
        // Pad with empty lines
        croppedLines.push(' '.repeat(this.width));
      }
    }

    return croppedLines.join('\n');
  }
}

// Factory functions
export function createStandardRenderer(session?: ISession): AIOSRenderer {
  return new AIOSRenderer({
    width: STANDARD_TERMINAL.width,
    height: STANDARD_TERMINAL.height,
    session,
    compact: false,
  });
}

export function createMiniRenderer(session?: ISession): AIOSRenderer {
  return new AIOSRenderer({
    width: MINI_TERMINAL.width,
    height: MINI_TERMINAL.height,
    session,
    compact: true,
  });
}

export function createMinimalRenderer(session?: ISession): AIOSRenderer {
  return new AIOSRenderer({
    width: MINIMAL_TERMINAL.width,
    height: MINIMAL_TERMINAL.height,
    session,
    compact: true,
  });
}

export function createRenderer(width: number, height: number, session?: ISession): AIOSRenderer {
  return new AIOSRenderer({ width, height, session });
}
