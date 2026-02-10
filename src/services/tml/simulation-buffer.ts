/**
 * Simulation Buffer for Dry-Run Mode
 *
 * A "mock" buffer that implements the same interface as AnsiBuffer
 * but tracks writes without performing them. Used for zero-cost
 * pre-flight TML validation.
 */

import type { AnsiStyle } from './ansi-buffer';
import { getStringWidth } from '@/lib/char-utils';
import { TERMINAL } from '@/schemas/constants';

// ==========================================
// Types
// ==========================================

/**
 * Clip event recorded during simulation
 */
export interface ClipEvent {
  /** Type of clip event */
  type: 'CHARACTER' | 'WIDE_CHARACTER' | 'LINE_TRUNCATION' | 'WRAP_OVERFLOW' | 'LAYOUT_OVERFLOW';
  /** X coordinate (if applicable) */
  x?: number;
  /** Y coordinate (if applicable) */
  y?: number;
  /** Character that was clipped (if applicable) */
  char?: string;
  /** Reason for clipping */
  reason: string;
  /** Human-readable message */
  message: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Statistics from simulation
 */
export interface SimulationStats {
  /** Total number of write operations that would have occurred */
  totalWrites: number;
  /** Pixel density that would have been achieved */
  wouldBePixelDensity: number;
  /** Number of clip events detected */
  clipEventCount: number;
  /** Number of cells that would have content */
  wouldBeContentCells: number;
}

// ==========================================
// SimulationBuffer Class
// ==========================================

/**
 * Simulation Buffer for dry-run TML rendering.
 *
 * Implements the same interface as AnsiBuffer but:
 * - Tracks clip events without writing to physical memory
 * - Does not record to telemetry
 * - Does not consume energy
 * - Has no side effects
 *
 * @example
 * ```typescript
 * const simBuffer = new SimulationBuffer(30, 20);
 * simBuffer.write(0, 0, 'X'); // Tracked but not written
 * simBuffer.write(35, 0, 'Y'); // Out of bounds, clip event recorded
 *
 * const events = simBuffer.getClipEvents();
 * console.log(events); // [{ type: 'CHARACTER', x: 35, y: 0, ... }]
 * ```
 */
export class SimulationBuffer {
  readonly width: number;
  readonly height: number;

  // Tracking state (no actual buffer storage)
  private writeCount = 0;
  private clipEvents: ClipEvent[] = [];
  private wouldBeContent: Set<string> = new Set(); // Tracks which cells would have content

  /**
   * Create a new simulation buffer.
   *
   * @param width - Terminal width in columns (default: TERMINAL.WIDTH)
   * @param height - Terminal height in rows (default: TERMINAL.HEIGHT)
   */
  constructor(width?: number, height?: number) {
    this.width = width ?? TERMINAL.WIDTH;
    this.height = height ?? TERMINAL.HEIGHT;
  }

  // ==========================================
  // AnsiBuffer-compatible methods (no-ops with tracking)
  // ==========================================

  /**
   * Simulate writing a character at the specified position.
   * Tracks the operation but does not write to any buffer.
   *
   * @param x - X coordinate (column)
   * @param y - Y coordinate (row)
   * @param char - Character to write
   * @param style - Optional style (ignored in simulation)
   * @returns Number of columns written (0 if clipped, 1 or 2 if tracked)
   */
  write(x: number, y: number, char: string, style?: AnsiStyle): number {
    // Track clip events (same logic as AnsiBuffer but no physical write)
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
      this.clipEvents.push({
        type: 'CHARACTER',
        x,
        y,
        char,
        reason: 'OUT_OF_BOUNDS',
        message: `Character '${char}' would be clipped at (${x},${y}) - outside buffer bounds`,
      });
      return 0;
    }

    const charWidth = getStringWidth(char);

    // Wide character clip check
    if (charWidth === 2 && x + 1 >= this.width) {
      this.clipEvents.push({
        type: 'WIDE_CHARACTER',
        x,
        y,
        char,
        reason: 'BOUNDARY_OVERFLOW',
        message: `Wide character '${char}' would be clipped at boundary (${x},${y})`,
      });
      return 0;
    }

    // Track that this cell would have content
    this.writeCount++;
    this.wouldBeContent.add(`${x},${y}`);
    if (charWidth === 2) {
      this.wouldBeContent.add(`${x + 1},${y}`);
    }

    return charWidth;
  }

  /**
   * Simulate writing a line of text.
   *
   * @param y - Row to write to
   * @param text - Text to write
   * @param startX - Starting column (default: 0)
   * @param style - Optional style (ignored in simulation)
   */
  writeLine(y: number, text: string, startX = 0, style?: AnsiStyle): void {
    if (y < 0 || y >= this.height) {
      return;
    }

    let currentX = startX;
    for (const char of text) {
      if (currentX >= this.width) {
        // Track line truncation
        this.clipEvents.push({
          type: 'LINE_TRUNCATION',
          x: currentX,
          y,
          reason: 'WIDTH_EXCEEDED',
          message: `Line truncated at column ${currentX}`,
        });
        break;
      }
      const written = this.write(currentX, y, char, style);
      currentX += written || 1;
    }
  }

  /**
   * Simulate writing text with automatic wrapping.
   *
   * @param x - Starting column
   * @param y - Starting row
   * @param maxWidth - Maximum line width
   * @param text - Text to write
   * @param style - Optional style (ignored in simulation)
   * @returns Next Y position after writing
   */
  writeWrapped(x: number, y: number, maxWidth: number, text: string, style?: AnsiStyle): number {
    // Simulate wrapping without actual writes
    const lines = this.simulateWrapText(text, maxWidth);
    let currentY = y;

    for (const line of lines) {
      if (currentY >= this.height) {
        this.clipEvents.push({
          type: 'WRAP_OVERFLOW',
          y: currentY,
          reason: 'HEIGHT_EXCEEDED',
          message: `Wrapped text exceeded available height`,
        });
        break;
      }
      this.writeLine(currentY, line, x, style);
      currentY++;
    }

    return currentY;
  }

  /**
   * Simulate filling a rectangular region.
   *
   * @param x - Starting column
   * @param y - Starting row
   * @param width - Width of rectangle
   * @param height - Height of rectangle
   * @param char - Fill character
   * @param style - Optional style (ignored in simulation)
   */
  fillRect(x: number, y: number, width: number, height: number, char: string, style?: AnsiStyle): void {
    for (let row = y; row < y + height && row < this.height; row++) {
      for (let col = x; col < x + width && col < this.width; col++) {
        if (row >= 0 && col >= 0) {
          this.write(col, row, char, style);
        }
      }
    }
  }

  /**
   * Simulate drawing a horizontal line.
   *
   * @param y - Row for the line
   * @param x - Starting column
   * @param width - Length of the line
   * @param char - Line character
   * @param style - Optional style (ignored in simulation)
   */
  drawHLine(y: number, x: number, width: number, char: string, style?: AnsiStyle): void {
    for (let col = x; col < x + width && col < this.width; col++) {
      if (col >= 0 && y >= 0 && y < this.height) {
        this.write(col, y, char, style);
      }
    }
  }

  /**
   * Simulate drawing a vertical line.
   *
   * @param x - Column for the line
   * @param y - Starting row
   * @param height - Length of the line
   * @param char - Line character
   * @param style - Optional style (ignored in simulation)
   */
  drawVLine(x: number, y: number, height: number, char: string, style?: AnsiStyle): void {
    for (let row = y; row < y + height && row < this.height; row++) {
      if (row >= 0 && x >= 0 && x < this.width) {
        this.write(x, row, char, style);
      }
    }
  }

  // ==========================================
  // No-op methods that would produce output
  // ==========================================

  /**
   * Returns empty string (no actual rendering in simulation).
   */
  render(): string {
    return '';
  }

  /**
   * Returns simulated snapshot (all spaces).
   */
  snapshot(): string {
    // Return simulated snapshot (all spaces, since we don't store actual chars)
    return Array.from({ length: this.height }, () => ' '.repeat(this.width)).join('\n');
  }

  /**
   * Clears tracking state.
   */
  clear(): void {
    this.writeCount = 0;
    this.wouldBeContent.clear();
  }

  /**
   * Returns space (no actual content in simulation).
   */
  getChar(): string {
    return ' ';
  }

  /**
   * Returns empty style (no actual style in simulation).
   */
  getStyle(): AnsiStyle {
    return {};
  }

  /**
   * Returns empty region (no actual content in simulation).
   */
  getRegion(): string[][] {
    return [];
  }

  // ==========================================
  // Simulation-specific methods
  // ==========================================

  /**
   * Calculate the pixel density that would be achieved.
   *
   * @returns Ratio of non-space characters to total cells (0.0 - 1.0)
   */
  calculatePixelDensity(): number {
    return this.wouldBeContent.size / (this.width * this.height);
  }

  /**
   * No-op: Does not record to telemetry (maintains no-side-effects guarantee).
   */
  recordPixelDensity(): void {
    // Intentionally empty: Simulation does not record to telemetry
  }

  /**
   * Get all collected clip events from the simulation.
   *
   * @returns Array of clip events
   */
  getClipEvents(): ClipEvent[] {
    return [...this.clipEvents];
  }

  /**
   * Get simulation statistics.
   *
   * @returns Statistics about the simulated render
   */
  getStats(): SimulationStats {
    return {
      totalWrites: this.writeCount,
      wouldBePixelDensity: this.calculatePixelDensity(),
      clipEventCount: this.clipEvents.length,
      wouldBeContentCells: this.wouldBeContent.size,
    };
  }

  /**
   * Reset simulation state for a new simulation.
   */
  reset(): void {
    this.writeCount = 0;
    this.clipEvents = [];
    this.wouldBeContent.clear();
  }

  /**
   * Log a clip event directly (for layout validators).
   *
   * @param event - Clip event to record
   */
  logClipEvent(event: ClipEvent): void {
    this.clipEvents.push(event);
  }

  // ==========================================
  // Private Helpers
  // ==========================================

  /**
   * Simulate text wrapping without actually wrapping.
   *
   * @param text - Text to wrap
   * @param maxWidth - Maximum line width
   * @returns Array of wrapped lines
   */
  private simulateWrapText(text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    const paragraphs = text.split('\n');

    for (const paragraph of paragraphs) {
      if (getStringWidth(paragraph) <= maxWidth) {
        lines.push(paragraph);
        continue;
      }

      let currentLine = '';
      let currentWidth = 0;

      for (const char of paragraph) {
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

      if (currentLine) {
        lines.push(currentLine);
      }
    }

    return lines.length > 0 ? lines : [''];
  }
}
