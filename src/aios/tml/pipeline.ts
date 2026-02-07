/**
 * TML Unified Rendering Pipeline
 *
 * Single entry point for all TML rendering operations.
 * Consolidates ServerRenderer's manual ANSI string concatenation with
 * TML parser's AnsiBuffer approach.
 */

import { AnsiBuffer } from './ansi-buffer';
import { parseTML } from './parser';
import { renderNodeTree } from './tags';
import { registerStyleRenderers } from './style-renderers';
import { TERMINAL, calculateVisualHeat, calculatePixelDensity } from '../protocol';

/**
 * Render result containing all output formats
 */
export interface RenderResult {
  /** ANSI-encoded string with color codes */
  ansi: string;
  /** Clean ASCII snapshot (no color codes) */
  snapshot: string;
  /** Pixel density ratio (0.0 - 1.0) */
  pixelDensity: number;
  /** Visual heat score (0 - 100) */
  visualHeat: number;
}

/**
 * Unified TML render function - single entry point for all rendering.
 *
 * This function consolidates the rendering pipeline:
 * 1. Initialize AnsiBuffer with terminal dimensions
 * 2. Register all style renderers
 * 3. Parse TML markup
 * 4. Render to buffer
 * 5. Calculate metrics
 *
 * @param tmlMarkup - TML markup string to render
 * @returns Render result with ANSI, snapshot, and metrics
 * @throws Error if TML parsing fails
 *
 * @example
 * ```typescript
 * const result = renderTML('<Box title="Hello">World</Box>');
 * console.log(result.ansi);        // ANSI-encoded output
 * console.log(result.snapshot);    // Clean ASCII
 * console.log(result.pixelDensity); // 0.15
 * console.log(result.visualHeat);   // 25
 * ```
 */
export function renderTML(tmlMarkup: string): RenderResult {
  // Initialize buffer with terminal dimensions
  const buffer = new AnsiBuffer(TERMINAL.WIDTH, TERMINAL.HEIGHT);

  // Register style renderers (Color, Effect)
  registerStyleRenderers();

  // Parse TML markup and render to buffer
  const nodes = parseTML(tmlMarkup);
  renderNodeTree(buffer, nodes);

  // Generate outputs
  const snapshot = buffer.snapshot();
  const nonSpaceChars = snapshot.replace(/\s/g, '').length;
  const pixelDensity = calculatePixelDensity(nonSpaceChars);

  return {
    ansi: buffer.render(),
    snapshot,
    pixelDensity,
    visualHeat: calculateVisualHeat(tmlMarkup.length, pixelDensity),
  };
}

/**
 * Render TML with custom dimensions (for testing or non-standard terminals).
 *
 * @param tmlMarkup - TML markup string
 * @param width - Terminal width in characters
 * @param height - Terminal height in characters
 * @returns Render result
 */
export function renderTMLWithDimensions(
  tmlMarkup: string,
  width: number,
  height: number
): RenderResult {
  const buffer = new AnsiBuffer(width, height);
  registerStyleRenderers();

  const nodes = parseTML(tmlMarkup);
  renderNodeTree(buffer, nodes);

  const snapshot = buffer.snapshot();
  const nonSpaceChars = snapshot.replace(/\s/g, '').length;
  const totalCells = width * height;
  const pixelDensity = Math.min(nonSpaceChars / totalCells, 1.0);

  return {
    ansi: buffer.render(),
    snapshot,
    pixelDensity,
    visualHeat: calculateVisualHeat(tmlMarkup.length, pixelDensity),
  };
}

/**
 * Quick render for simple TML without metrics calculation.
 * Useful for testing or when only ANSI output is needed.
 *
 * @param tmlMarkup - TML markup string
 * @returns ANSI-encoded string
 */
export function renderTMLQuick(tmlMarkup: string): string {
  const buffer = new AnsiBuffer(TERMINAL.WIDTH, TERMINAL.HEIGHT);
  registerStyleRenderers();

  try {
    const nodes = parseTML(tmlMarkup);
    renderNodeTree(buffer, nodes);
    return buffer.render();
  } catch (error) {
    return `Error: ${error instanceof Error ? error.message : String(error)}`;
  }
}
