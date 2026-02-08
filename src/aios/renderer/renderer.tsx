/**
 * AIOS Renderer
 * Main renderer implementation that converts IUIState to ANSI strings using Ink.
 *
 * This module implements the IRenderer interface defined in the core protocol,
 * providing deterministic, sandboxed rendering of Virtual DOM trees.
 *
 * AIOS 1.0 Protocol Features:
 * - 30x20 minimal terminal dimensions (default)
 * - flexWeight-based layout system
 * - Automatic Ref indexing for interactive elements
 * - Glitch mode for heat/energy states
 */

import React from 'react';
import { render } from 'ink';
import type { IRenderer, IUIState, ISession } from '../protocol/core';
import { validateState, validateDimensions } from './validation';
import { MockStdout } from './mock-stdout';
import { RootComponent } from './root-component';
import { executePipeline } from './render-pipeline';
import {
  type RendererConfig,
  STANDARD_TERMINAL,
  MINI_TERMINAL,
  MINIMAL_TERMINAL,
  mergeConfig,
} from './renderer-config';

// Re-exports for public API
export type { RendererConfig } from './renderer-config';
export { STANDARD_TERMINAL, MINI_TERMINAL, MINIMAL_TERMINAL } from './renderer-config';
export { Spinner, ProgressBar, GlitchOverlay } from './components';
export { RefIndexer } from './layout';

/**
 * AIOS Renderer class implementing the IRenderer interface.
 *
 * This renderer:
 * - Is deterministic: same state always produces same output
 * - Is sandboxed: no network access, no external dependencies
 * - Handles CJK characters correctly using string-width
 * - Crops output to fixed dimensions (30x20 by default for AIOS 1.0)
 * - Supports flexWeight-based layout
 * - Implements automatic ref indexing
 * - Provides glitch effects for heat/energy states
 */
export class AIOSRenderer implements IRenderer {
  private config: RendererConfig;

  /**
   * Create a new renderer instance.
   * @param config - Renderer configuration (defaults to MINIMAL_TERMINAL 30x20)
   */
  constructor(config: Partial<RendererConfig> = {}) {
    this.config = mergeConfig(config);
  }

  /**
   * Render a UI state to an ANSI string.
   *
   * @param state - The UI state to render
   * @returns ANSI string representation of the UI
   * @throws Error if state validation fails
   *
   * @example
   * ```typescript
   * const renderer = new AIOSRenderer();
   * const ansi = renderer.render({
   *   root: {
   *     type: 'box',
   *     props: { borderStyle: 'classic', title: 'AIOS' },
   *     children: [
   *       { type: 'text', props: { content: 'Hello' } }
   *     ]
   *   },
   *   lastUpdated: Date.now()
   * });
   * ```
   */
  render(state: IUIState): string {
    validateState(state);

    const mockStdout = new MockStdout(this.config.width, this.config.height);
    const instance = this.renderToStdout(state, mockStdout);

    try {
      const rawOutput = mockStdout.getOutput();
      return executePipeline(rawOutput, this.config);
    } finally {
      instance.unmount();
    }
  }

  /**
   * Render to a mock stdout instance.
   * Separated for testability.
   */
  private renderToStdout(state: IUIState, stdout: MockStdout) {
    const element = React.createElement(RootComponent, {
      state,
      config: this.config,
    });

    return render(element, {
      stdout: stdout as unknown as NodeJS.WriteStream,
      stdin: process.stdin,
      debug: false,
      exitOnCtrlC: false,
      patchConsole: false,
    });
  }

  /**
   * Get the configured dimensions of the virtual screen.
   * @returns Object with width and height
   */
  getDimensions(): { width: number; height: number } {
    return {
      width: this.config.width,
      height: this.config.height,
    };
  }

  /**
   * Create a new renderer with different dimensions.
   * @param config - New configuration
   * @returns New renderer instance
   */
  withConfig(config: Partial<RendererConfig>): AIOSRenderer {
    return new AIOSRenderer({
      ...this.config,
      ...config,
    });
  }

  /**
   * Set session for glitch effect detection.
   * @param session - Session state containing metabolism data
   */
  setSession(session: ISession): void {
    this.config.session = session;
  }
}

// ==========================================
// Factory Functions
// ==========================================

/**
 * Create a standard 80x24 terminal renderer.
 */
export function createStandardRenderer(): AIOSRenderer {
  return new AIOSRenderer(STANDARD_TERMINAL);
}

/**
 * Create a mini 30x20 terminal renderer.
 * @deprecated Use createMinimalRenderer instead for AIOS 1.0
 */
export function createMiniRenderer(): AIOSRenderer {
  return new AIOSRenderer(MINI_TERMINAL);
}

/**
 * Create a minimal 30x20 terminal renderer (AIOS 1.0 default).
 * Enables compact mode and flexWeight layout.
 */
export function createMinimalRenderer(): AIOSRenderer {
  return new AIOSRenderer(MINIMAL_TERMINAL);
}

/**
 * Create a renderer with custom dimensions.
 *
 * @param width - Terminal width in columns (must be a positive integer)
 * @param height - Terminal height in rows (must be a positive integer)
 * @returns New renderer instance
 * @throws Error if width or height are invalid
 */
export function createRenderer(width: number, height: number): AIOSRenderer {
  validateDimensions(width, height);
  return new AIOSRenderer({ width, height });
}
