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
import { render, Box, Text } from 'ink';
import type { IRenderer, IUIState, IBox, IText, IList, IInput, ISession } from '../protocol/core';
import { UIStateSchema } from '../protocol/schema';
import { BoxComponent } from './box';
import { TextComponent } from './text';
import { ListComponent } from './list';
import { InputComponent } from './input';
import { cropToDimensions, RefIndexer, Spinner, ProgressBar, GlitchOverlay } from './utils';
import { EventEmitter } from 'events';

// ==========================================
// Renderer Configuration
// ==========================================

export interface RendererConfig {
  /** Terminal width in columns */
  width: number;
  /** Terminal height in rows */
  height: number;
  /** Theme mode */
  theme?: 'dark' | 'light';
  /** Session state for glitch effects */
  session?: ISession;
  /** Enable compact mode for minimal spacing */
  compact?: boolean;
}

/** Standard terminal dimensions (legacy) */
export const STANDARD_TERMINAL: RendererConfig = {
  width: 80,
  height: 24,
};

/** Mini mode dimensions */
export const MINI_TERMINAL: RendererConfig = {
  width: 30,
  height: 20,
};

/** Minimal terminal dimensions - AIOS 1.0 default (30x20) */
export const MINIMAL_TERMINAL: RendererConfig = {
  width: 30,
  height: 20,
  compact: true,
};

// ==========================================
// Mock stdout for capturing Ink output
// ==========================================

/**
 * Mock stdout that captures all written data.
 * Used to extract the ANSI output from Ink without actually writing to terminal.
 *
 * Extends EventEmitter to satisfy Ink's requirements for stdout.
 * Implements isTTY to enable ANSI color output from Ink/chalk.
 */
class MockStdout extends EventEmitter {
  private buffer: string[] = [];
  public columns: number;
  public rows: number;
  public isTTY: boolean = true;

  constructor(columns: number, rows: number) {
    super();
    this.columns = columns;
    this.rows = rows;
  }

  write(chunk: string | Buffer): boolean {
    this.buffer.push(typeof chunk === 'string' ? chunk : chunk.toString());
    return true;
  }

  getOutput(): string {
    // Join all output and strip ANSI cursor movement sequences
    // Ink adds cursor positioning that we don't need for snapshots
    return this.buffer.join('');
  }

  clear(): void {
    this.buffer = [];
  }
}

// ==========================================
// Root Component
// ==========================================

/**
 * Root component that renders the entire UI state tree.
 */
interface RootComponentProps {
  state: IUIState;
  config: RendererConfig;
}

function RootComponent({ state, config }: RootComponentProps): React.ReactElement {
  const { root } = state;

  // Process VDOM for automatic ref indexing
  const refIndexer = new RefIndexer();
  const processedRoot = refIndexer.process(root);

  // Render the root node based on its type
  const renderNode = (): React.ReactElement => {
    switch (processedRoot.type) {
      case 'box':
        return (
          <BoxComponent
            node={processedRoot as IBox}
            availableWidth={config.width}
            availableHeight={config.height}
            compact={config.compact}
          />
        );
      case 'text':
        return (
          <TextComponent
            node={processedRoot as IText}
            maxWidth={config.width}
            compact={config.compact}
          />
        );
      case 'list':
        return (
          <ListComponent
            node={processedRoot as IList}
            maxWidth={config.width}
            compact={config.compact}
          />
        );
      case 'input':
        return (
          <InputComponent
            node={processedRoot as IInput}
            maxWidth={config.width}
            compact={config.compact}
          />
        );
      default:
        return (
          <Text color="red">
            {`[Error: Unknown root node type "${(processedRoot as any).type}"]`}
          </Text>
        );
    }
  };

  return (
    <Box
      width={config.width}
      height={config.height}
      flexDirection="column"
    >
      {renderNode()}
    </Box>
  );
}

// ==========================================
// Renderer Implementation
// ==========================================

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
    this.config = {
      ...MINIMAL_TERMINAL,
      ...config,
    };
  }

  /**
   * Validate the UI state using Zod schema.
   * @throws Error if state is invalid
   */
  private validateState(state: IUIState): void {
    const result = UIStateSchema.safeParse(state);
    if (!result.success) {
      const issues = result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new Error(`Invalid UI state: ${issues}`);
    }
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
    // 1. Validate input state
    this.validateState(state);

    // 2. Create mock stdout for capturing output
    const mockStdout = new MockStdout(this.config.width, this.config.height);

    // 3. Create React element tree
    const element = React.createElement(RootComponent, {
      state,
      config: this.config,
    });

    // 4. Render using Ink with mock stdout
    const instance = render(element, {
      stdout: mockStdout as unknown as NodeJS.WriteStream,
      stdin: process.stdin,
      debug: false,
      exitOnCtrlC: false,
      patchConsole: false,
    });

    try {
      // 5. Get the output
      let output = mockStdout.getOutput();

      // 6. Strip cursor positioning ANSI sequences for clean snapshot
      output = this.stripAnsiSequences(output);

      // 7. Apply glitch overlay if session has heat/energy issues
      if (this.config.session) {
        const { energy, heat } = this.config.session.metabolism;
        if (heat > 80 || energy < 20) {
          output = GlitchOverlay.apply(output, this.config.width, this.config.height, heat, energy);
        }
      }

      // 8. Crop to fixed dimensions (30x20 for AIOS 1.0)
      output = cropToDimensions(output, this.config.width, this.config.height);

      // 9. Ensure output ends with newline for terminal compatibility
      if (!output.endsWith('\n')) {
        output += '\n';
      }

      return output;
    } finally {
      // Always unmount to clean up, even if an error occurs
      instance.unmount();
    }
  }

  /**
   * Strip ANSI escape sequences that are not needed for snapshots.
   * Removes cursor positioning and other terminal control sequences.
   */
  private stripAnsiSequences(output: string): string {
    // Remove cursor hide/show sequences
    let cleaned = output.replace(/\u001B\[\?25[hl]/g, '');

    // Remove cursor positioning sequences (ESC[row;colH or ESC[row;colf)
    cleaned = cleaned.replace(/\u001B\[\d*;?\d*[Hf]/g, '');

    // Remove cursor up/down/forward/backward sequences
    cleaned = cleaned.replace(/\u001B\[[0-9]*[ABCD]/g, '');

    // Remove erase display/line sequences
    cleaned = cleaned.replace(/\u001B\[[0-2]?[JK]/g, '');

    // Remove scroll region sequences
    cleaned = cleaned.replace(/\u001B\[[0-9]*;?[0-9]*[r]/g, '');

    // Remove save/restore cursor sequences
    cleaned = cleaned.replace(/\u001B[78]/g, '');

    // Remove clear screen sequences
    cleaned = cleaned.replace(/\u001B\[2J/g, '');

    return cleaned;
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
/** Maximum allowed dimension to prevent memory issues */
const MAX_DIMENSION = 1000;

export function createRenderer(width: number, height: number): AIOSRenderer {
  if (!Number.isInteger(width) || width <= 0) {
    throw new Error(`Invalid width: ${width}. Must be a positive integer.`);
  }
  if (!Number.isInteger(height) || height <= 0) {
    throw new Error(`Invalid height: ${height}. Must be a positive integer.`);
  }
  if (width > MAX_DIMENSION) {
    throw new Error(`Invalid width: ${width}. Must not exceed ${MAX_DIMENSION}.`);
  }
  if (height > MAX_DIMENSION) {
    throw new Error(`Invalid height: ${height}. Must not exceed ${MAX_DIMENSION}.`);
  }
  return new AIOSRenderer({ width, height });
}

// ==========================================
// Component Exports for Advanced Usage
// ==========================================

export { Spinner, ProgressBar, GlitchOverlay, RefIndexer };

// ==========================================
// Default Export
// ==========================================

export default AIOSRenderer;
