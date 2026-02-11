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
// Re-exports from Kernel (convenience)
// ==========================================

export {
  TMLAgent,
  createTMLAgent,
  createTMLSession,
} from '@/services/kernel/agent-tml';

export { createSession } from '@/services/session/factory';
export {
  addMessageToHistory,
  createUserMessage,
} from '@/services/session/mutations';

// ==========================================
// Server Renderer (for server/API contexts)
// ==========================================

export {
  ServerRenderer,
  createServerRenderer,
  createMiniServerRenderer,
} from './server-renderer';

// ==========================================
// Default Export
// ==========================================

export { TMLBridgeImpl as default } from './tml-bridge';
