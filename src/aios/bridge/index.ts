/**
 * AIOS Bridge Module
 *
 * The integration layer between Kernel (brain) and Renderer (view).
 * Provides the KernelBridge class for seamless connection of AI processing
 * to terminal rendering with streaming ANSI output.
 *
 * @example
 * ```typescript
 * import { KernelBridge, createKernelBridge } from './bridge';
 *
 * // Create bridge
 * const bridge = createKernelBridge();
 *
 * // Process input and stream ANSI output
 * const stream = await bridge.processInput('sess_123', 'Show a welcome screen');
 * const reader = stream.getReader();
 *
 * while (true) {
 *   const { done, value } = await reader.read();
 *   if (done) break;
 *   process.stdout.write(value);
 * }
 * ```
 */

// ==========================================
// Main Bridge
// ==========================================

export {
  KernelBridge,
  createKernelBridge,
  createMiniKernelBridge,
} from './KernelBridge';

export type {
  KernelBridgeConfig,
  ProcessInputOptions,
  ProcessInputResult,
  ProcessInputStreamResult,
  Frame,
} from './KernelBridge';

// ==========================================
// Re-exports from Kernel (convenience)
// ==========================================

export {
  // Agent
  AIOSAgent,
  createAgent,
  createSession,
  // Session updates
  updateSessionUI,
  addMessageToHistory,
  createUserMessage,
  // Session management
  InMemorySessionStore,
  SessionManager,
  // Tools
  executeTool,
} from '../kernel';

// ==========================================
// Server Renderer (for server/API contexts)
// ==========================================

export {
  ServerRenderer,
  createServerRenderer,
  createMiniServerRenderer,
} from './ServerRenderer';

// ==========================================
// Default Export
// ==========================================

export { KernelBridge as default } from './KernelBridge';
