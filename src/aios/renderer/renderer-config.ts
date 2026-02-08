/**
 * Renderer Configuration Types and Defaults
 */

import type { ISession } from '../protocol/core';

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

/**
 * Merge partial config with defaults.
 */
export function mergeConfig(partial: Partial<RendererConfig> = {}): RendererConfig {
  return {
    ...MINIMAL_TERMINAL,
    ...partial,
  };
}
