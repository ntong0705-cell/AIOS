/**
 * AIOS Renderer Utilities
 * Helper functions for CJK width calculation, cropping, border rendering,
 * flexWeight layout, progress bars, spinners, and glitch effects.
 */

import stringWidth from 'string-width';
import type { IVirtualNode, IBox, ISession } from '../protocol/core';

// Border character definitions for different styles
export const BORDER_CHARS = {
  single: {
    topLeft: '┌',
    topRight: '┐',
    bottomLeft: '└',
    bottomRight: '┘',
    horizontal: '─',
    vertical: '│',
  },
  double: {
    topLeft: '╔',
    topRight: '╗',
    bottomLeft: '╚',
    bottomRight: '╝',
    horizontal: '═',
    vertical: '║',
  },
  round: {
    topLeft: '╭',
    topRight: '╮',
    bottomLeft: '╰',
    bottomRight: '╯',
    horizontal: '─',
    vertical: '│',
  },
  classic: {
    topLeft: '+',
    topRight: '+',
    bottomLeft: '+',
    bottomRight: '+',
    horizontal: '-',
    vertical: '|',
  },
  none: {
    topLeft: '',
    topRight: '',
    bottomLeft: '',
    bottomRight: '',
    horizontal: '',
    vertical: '',
  },
} as const;

export type BorderStyle = keyof typeof BORDER_CHARS;

/**
 * Calculate the display width of a string, accounting for CJK characters.
 * Uses string-width library for accurate width calculation.
 */
export function getStringWidth(str: string): number {
  return stringWidth(str);
}

/**
 * Crop a string to fit within a specified column width.
 * Handles CJK characters correctly by using string-width.
 */
export function cropString(str: string, maxWidth: number): string {
  if (getStringWidth(str) <= maxWidth) {
    return str;
  }

  let result = '';
  let width = 0;

  for (const char of str) {
    const charWidth = getStringWidth(char);
    if (width + charWidth > maxWidth) {
      break;
    }
    result += char;
    width += charWidth;
  }

  return result;
}

/**
 * Wrap text into lines that fit within a specified width.
 * Handles CJK characters and respects word boundaries when possible.
 */
export function wrapText(text: string, maxWidth: number): string[] {
  if (!text) return [''];

  const lines: string[] = [];
  const paragraphs = text.split('\n');

  for (const paragraph of paragraphs) {
    if (getStringWidth(paragraph) <= maxWidth) {
      lines.push(paragraph);
      continue;
    }

    let currentLine = '';
    let currentWidth = 0;

    // Split by words while capturing whitespace as separate tokens
    const tokens = paragraph.split(/(\s+)/);

    for (const token of tokens) {
      // Skip empty tokens
      if (!token) continue;

      const tokenWidth = getStringWidth(token);

      if (tokenWidth > maxWidth) {
        // Token is longer than max width, need to break it (for non-whitespace tokens)
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
          currentWidth = 0;
        }

        for (const char of token) {
          const charWidth = getStringWidth(char);
          if (currentWidth + charWidth > maxWidth) {
            lines.push(currentLine);
            currentLine = char;
            currentWidth = charWidth;
          } else {
            currentLine += char;
            currentWidth += charWidth;
          }
        }
      } else if (currentWidth + tokenWidth > maxWidth) {
        // Adding this token would exceed maxWidth
        lines.push(currentLine);
        // Don't start a new line with just whitespace
        if (token.trim().length > 0) {
          currentLine = token;
          currentWidth = tokenWidth;
        } else {
          currentLine = '';
          currentWidth = 0;
        }
      } else {
        currentLine += token;
        currentWidth += tokenWidth;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [''];
}

/**
 * Truncate text with ellipsis if it exceeds max width.
 */
export function truncateText(text: string, maxWidth: number, ellipsis = '…'): string {
  const textWidth = getStringWidth(text);
  if (textWidth <= maxWidth) {
    return text;
  }

  const ellipsisWidth = getStringWidth(ellipsis);
  const availableWidth = maxWidth - ellipsisWidth;

  let result = '';
  let width = 0;

  for (const char of text) {
    const charWidth = getStringWidth(char);
    if (width + charWidth > availableWidth) {
      break;
    }
    result += char;
    width += charWidth;
  }

  return result + ellipsis;
}

/**
 * Pad a string to a specific display width.
 * Handles CJK characters correctly.
 */
export function padToWidth(str: string, targetWidth: number, align: 'left' | 'right' | 'center' = 'left'): string {
  const currentWidth = getStringWidth(str);
  const paddingNeeded = targetWidth - currentWidth;

  if (paddingNeeded <= 0) {
    return str;
  }

  const leftPad = align === 'center' ? Math.floor(paddingNeeded / 2)
    : align === 'right' ? paddingNeeded
      : 0;
  const rightPad = paddingNeeded - leftPad;

  return ' '.repeat(leftPad) + str + ' '.repeat(rightPad);
}

/**
 * Crop ANSI output to fixed dimensions.
 * Splits output into lines and crops to width x height.
 */
export function cropToDimensions(output: string, width: number, height: number): string {
  const lines = output.split('\n');
  const croppedLines: string[] = [];

  for (let i = 0; i < height; i++) {
    if (i >= lines.length) {
      // Fill remaining lines with spaces
      croppedLines.push(' '.repeat(width));
      continue;
    }

    const line = lines[i];
    const lineWidth = getStringWidth(line);

    if (lineWidth > width) {
      // Crop line to width
      croppedLines.push(cropString(line, width));
    } else if (lineWidth < width) {
      // Pad line to width
      croppedLines.push(line + ' '.repeat(width - lineWidth));
    } else {
      croppedLines.push(line);
    }
  }

  return croppedLines.join('\n');
}

/**
 * Get border characters for a specific style.
 *
 * @param style - The border style to use (single, double, round, classic)
 * @returns The border character set for the given style
 * @throws Error if the style is invalid
 */
export function getBorderChars(style: BorderStyle = 'single') {
  const chars = BORDER_CHARS[style];
  if (!chars) {
    throw new Error(`Invalid border style: ${style}. Valid styles are: ${Object.keys(BORDER_CHARS).join(', ')}`);
  }
  return chars;
}

/**
 * Create a horizontal border line.
 */
export function createHorizontalBorder(width: number, style: BorderStyle, isTop = true): string {
  const chars = getBorderChars(style);
  const horizontal = chars.horizontal.repeat(Math.max(0, width - 2));
  return isTop
    ? chars.topLeft + horizontal + chars.topRight
    : chars.bottomLeft + horizontal + chars.bottomRight;
}

/**
 * Create a title bar with centered title.
 */
export function createTitleBar(width: number, style: BorderStyle, title: string): string {
  const chars = getBorderChars(style);
  const maxTitleWidth = Math.max(0, width - 4); // Account for borders and spaces
  const displayTitle = cropString(title, maxTitleWidth);
  const paddedTitle = padToWidth(displayTitle, maxTitleWidth, 'center');

  return chars.topLeft + ' ' + paddedTitle + ' ' + chars.topRight;
}

// ==========================================
// FlexWeight Layout System
// ==========================================

export interface FlexLayoutResult {
  /** Calculated dimensions for each child */
  dimensions: Array<{ width: number; height: number }>;
  /** Total weight of all children */
  totalWeight: number;
}

/**
 * Calculate flex layout dimensions for children based on flexWeight.
 *
 * In a 30x20 grid, children with flexWeight are allocated space proportionally.
 * Children without flexWeight use their intrinsic size or equal distribution.
 *
 * @param children - Array of virtual nodes
 * @param availableWidth - Available width for row layout
 * @param availableHeight - Available height for column layout
 * @param flexDirection - Direction of flex layout ('row' or 'column')
 * @returns Layout result with dimensions for each child
 *
 * @example
 * ```typescript
 * const children = [
 *   { type: 'box', flexWeight: 1, props: {} },
 *   { type: 'box', flexWeight: 2, props: {} },
 * ];
 * // In 30x20 column layout: child1 gets 6 rows, child2 gets 12 rows
 * const layout = calculateFlexLayout(children, 30, 20, 'column');
 * ```
 */
export function calculateFlexLayout(
  children: IVirtualNode[],
  availableWidth: number,
  availableHeight: number,
  flexDirection: 'row' | 'column' = 'column'
): FlexLayoutResult {
  if (children.length === 0) {
    return { dimensions: [], totalWeight: 0 };
  }

  // Calculate total flex weight
  const totalWeight = children.reduce((sum, child) => sum + (child.flexWeight || 1), 0);

  // Calculate available space (accounting for borders if present)
  const availableSpace = flexDirection === 'row' ? availableWidth : availableHeight;

  // Calculate dimensions for each child
  const dimensions = children.map(child => {
    const weight = child.flexWeight || 1;
    const ratio = weight / totalWeight;
    const allocatedSpace = Math.floor(availableSpace * ratio);

    if (flexDirection === 'row') {
      return {
        width: Math.max(1, allocatedSpace),
        height: availableHeight,
      };
    } else {
      return {
        width: availableWidth,
        height: Math.max(1, allocatedSpace),
      };
    }
  });

  // Distribute any remaining space due to rounding
  const usedSpace = dimensions.reduce((sum, dim) =>
    sum + (flexDirection === 'row' ? dim.width : dim.height), 0);
  const remainingSpace = availableSpace - usedSpace;

  if (remainingSpace > 0 && dimensions.length > 0) {
    // Add remaining space to the last child
    const lastIndex = dimensions.length - 1;
    if (flexDirection === 'row') {
      dimensions[lastIndex].width += remainingSpace;
    } else {
      dimensions[lastIndex].height += remainingSpace;
    }
  }

  return { dimensions, totalWeight };
}

// ==========================================
// Automatic Ref Indexing System
// ==========================================

/**
 * RefIndexer automatically assigns visual indices to interactive elements.
 *
 * Traverses the VDOM tree and adds index prefixes (e.g., "(1)", "[A]") to
 * nodes with id attributes that are considered interactive.
 *
 * @example
 * ```typescript
 * const indexer = new RefIndexer();
 * const processed = indexer.process(vdom);
 * // Nodes with id get prefixed: "(1) Submit Button"
 * ```
 */
export class RefIndexer {
  private index: number = 1;
  private useLetters: boolean = false;

  /**
   * Reset the indexer state.
   */
  reset(): void {
    this.index = 1;
  }

  /**
   * Enable letter-based indexing (A, B, C...) instead of numbers.
   */
  useLetterIndexing(useLetters: boolean): void {
    this.useLetters = useLetters;
  }

  /**
   * Get the next index label.
   * @returns Index string like "(1)" or "[A]", "[Z]", "[27]" (falls back to numbers after Z)
   */
  private getNextLabel(): string {
    if (this.useLetters) {
      // Convert number to letter (1->A, 2->B, etc.)
      // Fall back to numbers after Z (26 letters)
      if (this.index > 26) {
        const label = `[${this.index}]`;
        this.index++;
        return label;
      }
      const letter = String.fromCharCode(64 + this.index);
      this.index++;
      return `[${letter}]`;
    } else {
      const label = `(${this.index})`;
      this.index++;
      return label;
    }
  }

  /**
   * Check if a node is interactive (should receive an index).
   * Interactive nodes include: input, buttons, list items, etc.
   */
  private isInteractive(node: IVirtualNode): boolean {
    // Nodes with semantic roles that indicate interactivity
    const interactiveRoles = ['button', 'input', 'select', 'nav', 'alert', 'status'];
    if (node.semanticRole && interactiveRoles.includes(node.semanticRole)) {
      return true;
    }

    // Input nodes are always interactive
    if (node.type === 'input') {
      return true;
    }

    // List nodes are interactive (selectable items)
    if (node.type === 'list') {
      return true;
    }

    // Boxes with id that have onClick-like behavior (detected by id presence)
    if (node.type === 'box' && node.id) {
      return true;
    }

    return false;
  }

  /**
   * Process a VDOM node and add index prefixes where appropriate.
   * @param node - The virtual node to process
   * @returns Processed node (may be a modified copy)
   */
  process(node: IVirtualNode): IVirtualNode {
    // Process children first
    let processedChildren: IVirtualNode[] | undefined;
    if (node.children && node.children.length > 0) {
      processedChildren = node.children.map(child => this.process(child));
    }

    // Create processed node
    const processedNode: IVirtualNode = {
      ...node,
      children: processedChildren,
    };

    // Add index prefix if interactive and has id
    if (node.id && this.isInteractive(node)) {
      const label = this.getNextLabel();
      processedNode.props = {
        ...processedNode.props,
        _refIndex: label,
      };
    }

    return processedNode;
  }

  /**
   * Get the total number of indexed elements after processing.
   */
  getIndexCount(): number {
    return this.index - 1;
  }
}

// ==========================================
// Spinner Component
// ==========================================

/**
 * Spinner state for rotating animation.
 * Uses the classic `/ - \ |` sequence.
 */
export class Spinner {
  private static frames = ['/', '-', '\\', '|'];
  private currentFrame: number = 0;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  /**
   * Get the current spinner character.
   */
  getChar(): string {
    return Spinner.frames[this.currentFrame];
  }

  /**
   * Advance to the next frame.
   */
  next(): string {
    this.currentFrame = (this.currentFrame + 1) % Spinner.frames.length;
    return this.getChar();
  }

  /**
   * Start automatic spinning.
   * @param intervalMs - Milliseconds between frames (default: 100)
   * @param onFrame - Callback for each frame update
   */
  start(intervalMs: number = 100, onFrame?: (char: string) => void): void {
    this.stop();
    this.intervalId = setInterval(() => {
      const char = this.next();
      onFrame?.(char);
    }, intervalMs);
  }

  /**
   * Stop automatic spinning.
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Reset to the first frame.
   */
  reset(): void {
    this.currentFrame = 0;
  }

  /**
   * Get all frames for external animation control.
   */
  static getFrames(): string[] {
    return [...Spinner.frames];
  }
}

// ==========================================
// ProgressBar Component
// ==========================================

/**
 * Progress bar using high-density block characters.
 *
 * Uses `█` (Full Block) for filled portions and `░` (Light Shade) for empty.
 * Optimized for 30x20 minimal terminal display.
 *
 * @example
 * ```typescript
 * const bar = ProgressBar.render(75, 20); // 75% filled in 20 chars
 * // "███████████████░░░░░"
 * ```
 */
export class ProgressBar {
  private static readonly FULL_BLOCK = '█';
  private static readonly LIGHT_SHADE = '░';
  private static readonly MEDIUM_SHADE = '▒';
  private static readonly DARK_SHADE = '▓';

  /**
   * Render a progress bar string.
   *
   * @param percent - Progress percentage (0-100)
   * @param width - Total width of the progress bar in characters
   * @param showPercentage - Whether to append percentage text
   * @returns Progress bar string
   */
  static render(percent: number, width: number, showPercentage: boolean = false): string {
    const clampedPercent = Math.max(0, Math.min(100, percent));
    const filledWidth = Math.floor((clampedPercent / 100) * width);
    const emptyWidth = width - filledWidth;

    const filled = ProgressBar.FULL_BLOCK.repeat(filledWidth);
    const empty = ProgressBar.LIGHT_SHADE.repeat(emptyWidth);

    let result = filled + empty;

    if (showPercentage) {
      const percentText = ` ${Math.round(clampedPercent)}%`;
      result = cropString(result, width - percentText.length) + percentText;
    }

    return result;
  }

  /**
   * Render a compact progress bar for minimal displays.
   * Uses only 10 characters for the bar itself.
   *
   * @param percent - Progress percentage (0-100)
   * @returns Compact progress bar string (e.g., "█████░░░░░ 50%")
   */
  static renderCompact(percent: number): string {
    return ProgressBar.render(percent, 10, true);
  }

  /**
   * Render a gradient-style progress bar with multiple shade levels.
   *
   * @param percent - Progress percentage (0-100)
   * @param width - Total width of the progress bar
   * @returns Progress bar with gradient shading
   */
  static renderGradient(percent: number, width: number): string {
    const clampedPercent = Math.max(0, Math.min(100, percent));
    const filledWidth = Math.floor((clampedPercent / 100) * width);
    const partialWidth = Math.floor(((clampedPercent / 100) * width - filledWidth) * 3);

    let result = ProgressBar.FULL_BLOCK.repeat(filledWidth);

    // Add partial block based on remainder
    if (filledWidth < width) {
      const partialChar = partialWidth === 1 ? ProgressBar.LIGHT_SHADE
        : partialWidth === 2 ? ProgressBar.MEDIUM_SHADE
          : ProgressBar.DARK_SHADE;
      result += partialChar;
    }

    // Fill remaining with light shade
    const remaining = width - result.length;
    if (remaining > 0) {
      result += ProgressBar.LIGHT_SHADE.repeat(remaining);
    }

    return result;
  }
}

// ==========================================
// Glitch Overlay Effect
// ==========================================

/**
 * Glitch overlay for heat/energy stress states.
 *
 * When system heat is high (>80) or energy is low (<20), applies
 * visual "noise" using `░ ▒ ▓` characters to indicate system stress.
 *
 * @example
 * ```typescript
 * const output = GlitchOverlay.apply(text, 30, 20, 85, 15);
 * // Random noise characters overlaid on the output
 * ```
 */
export class GlitchOverlay {
  private static readonly NOISE_CHARS = ['░', '▒', '▓'];
  private static readonly GLITCH_CHARS = ['█', '▀', '▄', '▌', '▐'];

  /**
   * Apply glitch effect to output based on heat and energy levels.
   *
   * @param output - The original output string
   * @param width - Terminal width
   * @param height - Terminal height
   * @param heat - Current heat level (0-100)
   * @param energy - Current energy level (0-100)
   * @returns Modified output with glitch effects
   */
  static apply(output: string, width: number, height: number, heat: number, energy: number): string {
    const lines = output.split('\n');
    const intensity = Math.max(
      heat > 80 ? (heat - 80) / 20 : 0,
      energy < 20 ? (20 - energy) / 20 : 0
    );

    if (intensity <= 0) {
      return output;
    }

    // Use deterministic "random" based on line index for reproducibility
    const glitchedLines = lines.map((line, lineIndex) => {
      // Skip empty lines
      if (!line.trim()) return line;

      // Determine if this line should have glitch effect
      // Higher intensity = more lines affected
      const lineHash = (lineIndex * 31) % 100;
      const shouldGlitch = lineHash < (intensity * 50);

      if (!shouldGlitch) {
        return line;
      }

      // Apply glitch to random positions in the line
      const chars = line.split('');
      const numGlitches = Math.floor(intensity * 3) + 1;

      for (let i = 0; i < numGlitches; i++) {
        // Use deterministic position based on line and glitch index
        const pos = (lineIndex * 17 + i * 13) % chars.length;
        if (chars[pos] && chars[pos] !== ' ') {
          const noiseIndex = (lineIndex + i) % GlitchOverlay.NOISE_CHARS.length;
          chars[pos] = GlitchOverlay.NOISE_CHARS[noiseIndex];
        }
      }

      return chars.join('');
    });

    return glitchedLines.join('\n');
  }

  /**
   * Create a static noise pattern for background effects.
   *
   * @param width - Pattern width
   * @param height - Pattern height
   * @param density - Noise density (0-1)
   * @returns Multi-line string with noise pattern
   */
  static createNoisePattern(width: number, height: number, density: number = 0.3): string {
    const lines: string[] = [];

    for (let y = 0; y < height; y++) {
      let line = '';
      for (let x = 0; x < width; x++) {
        // Use deterministic pattern
        const shouldNoise = ((x * 7 + y * 13) % 100) < (density * 100);
        if (shouldNoise) {
          const charIndex = (x + y) % GlitchOverlay.NOISE_CHARS.length;
          line += GlitchOverlay.NOISE_CHARS[charIndex];
        } else {
          line += ' ';
        }
      }
      lines.push(line);
    }

    return lines.join('\n');
  }

  /**
   * Apply a "corrupted" effect to text, randomly replacing characters.
   *
   * @param text - Original text
   * @param corruptionLevel - Level of corruption (0-1)
   * @returns Corrupted text
   */
  static corruptText(text: string, corruptionLevel: number = 0.2): string {
    const chars = text.split('');
    return chars.map((char, index) => {
      if (char === ' ' || char === '\n') return char;
      // Use deterministic corruption based on index
      const shouldCorrupt = ((index * 17) % 100) < (corruptionLevel * 100);
      if (shouldCorrupt) {
        const charIndex = index % GlitchOverlay.GLITCH_CHARS.length;
        return GlitchOverlay.GLITCH_CHARS[charIndex];
      }
      return char;
    }).join('');
  }

  /**
   * Check if glitch effect should be applied based on session metabolism.
   *
   * @param session - Session state containing metabolism data
   * @returns True if glitch effect should be applied
   */
  static shouldApplyGlitch(session: ISession | undefined): boolean {
    if (!session) return false;
    const { energy, heat } = session.metabolism;
    return heat > 80 || energy < 20;
  }

  /**
   * Get glitch intensity based on session metabolism.
   *
   * @param session - Session state containing metabolism data
   * @returns Intensity value between 0 and 1
   */
  static getGlitchIntensity(session: ISession | undefined): number {
    if (!session) return 0;
    const { energy, heat } = session.metabolism;
    return Math.max(
      heat > 80 ? (heat - 80) / 20 : 0,
      energy < 20 ? (20 - energy) / 20 : 0
    );
  }
}

// ==========================================
// Typewriter Animation Helper
// ==========================================

/**
 * Typewriter animation state manager.
 *
 * Manages the progressive reveal of text character by character,
 * simulating a typewriter effect.
 *
 * @example
 * ```typescript
 * const typewriter = new Typewriter("Hello World", 50);
 * typewriter.start((text) => console.log(text));
 * ```
 */
export class Typewriter {
  private fullText: string;
  private currentIndex: number = 0;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private charDelay: number;

  constructor(text: string, charDelay: number = 50) {
    this.fullText = text;
    this.charDelay = charDelay;
  }

  /**
   * Get the currently visible text.
   */
  getCurrentText(): string {
    return this.fullText.slice(0, this.currentIndex);
  }

  /**
   * Check if the animation is complete.
   */
  isComplete(): boolean {
    return this.currentIndex >= this.fullText.length;
  }

  /**
   * Start the typewriter animation.
   * @param onUpdate - Callback called with current text on each update
   * @param onComplete - Callback called when animation completes
   */
  start(onUpdate: (text: string) => void, onComplete?: () => void): void {
    this.stop();
    this.currentIndex = 0;

    const tick = () => {
      if (this.currentIndex < this.fullText.length) {
        this.currentIndex++;
        onUpdate(this.getCurrentText());
      } else {
        this.stop();
        onComplete?.();
      }
    };

    // Initial display
    tick();

    // Continue if not complete
    if (!this.isComplete()) {
      this.intervalId = setInterval(tick, this.charDelay);
    }
  }

  /**
   * Stop the animation.
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Reset to the beginning.
   */
  reset(): void {
    this.stop();
    this.currentIndex = 0;
  }

  /**
   * Complete the animation immediately.
   */
  complete(): void {
    this.stop();
    this.currentIndex = this.fullText.length;
  }
}

// ==========================================
// Compact Mode Helpers
// ==========================================

/**
 * Calculate compact spacing values for minimal terminal displays.
 *
 * In compact mode, padding and margins are minimized to maximize
 * usable space in the 30x20 grid.
 *
 * @param normalValue - Normal spacing value
 * @param compact - Whether compact mode is enabled
 * @returns Adjusted spacing value
 */
export function getCompactSpacing(normalValue: number, compact?: boolean): number {
  if (!compact) return normalValue;
  return Math.max(0, Math.floor(normalValue / 2));
}

/**
 * Adjust border style for compact mode.
 * In compact mode, uses 'classic' style for minimal visual overhead.
 *
 * @param requestedStyle - Requested border style
 * @param compact - Whether compact mode is enabled
 * @returns Adjusted border style
 */
export function getCompactBorderStyle(
  requestedStyle: BorderStyle | undefined,
  compact?: boolean
): BorderStyle | undefined {
  if (!compact) return requestedStyle;
  // In compact mode, default to classic for minimal overhead
  return requestedStyle || 'classic';
}

/**
 * Calculate available content dimensions for a box in compact mode.
 *
 * @param width - Box width
 * @param height - Box height
 * @param borderStyle - Border style (if any)
 * @param padding - Padding value
 * @param compact - Whether compact mode is enabled
 * @returns Available content dimensions
 */
export function calculateCompactContentDimensions(
  width: number | undefined,
  height: number | undefined,
  borderStyle: BorderStyle | undefined,
  padding: number,
  compact?: boolean
): { contentWidth: number | undefined; contentHeight: number | undefined } {
  const borderWidth = borderStyle ? 2 : 0;
  const effectivePadding = getCompactSpacing(padding, compact);

  const contentWidth = width !== undefined
    ? Math.max(0, width - borderWidth - effectivePadding * 2)
    : undefined;

  const contentHeight = height !== undefined
    ? Math.max(0, height - borderWidth - effectivePadding * 2)
    : undefined;

  return { contentWidth, contentHeight };
}
