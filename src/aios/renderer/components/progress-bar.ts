/**
 * AIOS ProgressBar Component
 * High-density block character progress bar.
 */

import { cropString } from '../utils/text';

/**
 * Progress bar using high-density block characters.
 *
 * Uses `█` (Full Block) for filled portions and `░` (Light Shade) for empty.
 * Optimized for 30x20 minimal terminal display.
 */
export class ProgressBar {
  private static readonly FULL_BLOCK = '█';
  private static readonly LIGHT_SHADE = '░';
  private static readonly MEDIUM_SHADE = '▒';
  private static readonly DARK_SHADE = '▓';

  /**
   * Render a progress bar string.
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
   */
  static renderCompact(percent: number): string {
    return ProgressBar.render(percent, 10, true);
  }

  /**
   * Render a gradient-style progress bar with multiple shade levels.
   */
  static renderGradient(percent: number, width: number): string {
    const clampedPercent = Math.max(0, Math.min(100, percent));
    const filledWidth = Math.floor((clampedPercent / 100) * width);
    const partialWidth = Math.floor(((clampedPercent / 100) * width - filledWidth) * 3);

    let result = ProgressBar.FULL_BLOCK.repeat(filledWidth);

    // Add partial block based on remainder using lookup table
    if (filledWidth < width) {
      const partialChars = [ProgressBar.DARK_SHADE, ProgressBar.LIGHT_SHADE, ProgressBar.MEDIUM_SHADE];
      result += partialChars[partialWidth] ?? ProgressBar.DARK_SHADE;
    }

    // Fill remaining with light shade
    const remaining = width - result.length;
    if (remaining > 0) {
      result += ProgressBar.LIGHT_SHADE.repeat(remaining);
    }

    return result;
  }
}
