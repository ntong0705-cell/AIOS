/**
 * AIOS Bridge Module
 *
 * The integration layer between Kernel (brain) and Renderer (view).
 * Provides the TMLBridge for seamless connection of AI processing
 * to terminal rendering with streaming ANSI output.
 *
 * @example
 * ```typescript
 * import { TMLBridgeImpl, createTMLBridge } from './tml-bridge';
 *
 * // Create bridge
 * const bridge = createTMLBridge();
 *
 * // Process input and stream ANSI output
 * for await (const frame of bridge.processTMLStream('sess_123', 'Show a welcome screen')) {
 *   console.log(frame.ansi);
 * }
 * ```
 */

// ==========================================
// TML Bridge (Main)
// ==========================================

export {
  TMLBridgeImpl,
  createTMLBridge,
} from './tml-bridge';

export type {
  TMLBridge,
  TMLProcessResult,
} from './tml-bridge';

// ==========================================
// Server Renderer (for server/API contexts)
// ==========================================

export {
  ServerRenderer,
  createServerRenderer,
  createMiniServerRenderer,
} from './server-renderer';

