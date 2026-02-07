/**
 * AIOS Renderer Dimension Utilities
 * Functions for cropping output to fixed dimensions.
 */

import { getStringWidth, cropString } from './text';

/**
 * Crop ANSI output to fixed dimensions.
 * Splits output into lines and crops to width x height.
 */
export function cropToDimensions(output: string, width: number, height: number): string {
  const lines = output.split('\n');

  const cropLine = (line: string): string => {
    const lineWidth = getStringWidth(line);
    if (lineWidth > width) return cropString(line, width);
    if (lineWidth < width) return line + ' '.repeat(width - lineWidth);
    return line;
  };

  return Array.from({ length: height }, (_, i) =>
    i >= lines.length ? ' '.repeat(width) : cropLine(lines[i])
  ).join('\n');
}
