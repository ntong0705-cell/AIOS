/**
 * AIOS Bridge Configuration
 * Renderer configuration presets for different terminal sizes.
 */

import type { ServerRendererConfig } from './types';

/** Standard terminal dimensions (80x24) */
export const STANDARD_TERMINAL: ServerRendererConfig = {
  width: 80,
  height: 24,
};

/** Mini terminal dimensions (30x20) for AIOS 1.0 */
export const MINI_TERMINAL: ServerRendererConfig = {
  width: 30,
  height: 20,
};

/**
 * @deprecated Use MINI_TERMINAL instead. This alias is kept for backward compatibility.
 */
export { MINI_TERMINAL as MINIMAL_TERMINAL };
