/**
 * AIOS Runtime
 * Main event loop connecting all components - the "Heartbeat" of AIOS.
 *
 * Loop structure:
 * 1. Initialize Kernel → get initial ScreenDefinition
 * 2. Render → call Renderer → get Snapshot string
 * 3. Display → write to stdout (clear + draw)
 * 4. Wait → Input interceptor waits for keypress
 * 5. Dispatch → convert input → UserAction → send to Kernel
 * 6. Update → Kernel returns new ScreenDefinition → goto step 2
 */

import type { ScreenDefinition, UserAction } from './protocol/schema';
import { renderToSnapshot } from './renderer/engine';
import { initDisplay, cleanupDisplay, renderSnapshot } from './bridge/display';
import { initInput, cleanupInput, setFocusId } from './bridge/input';
import { logger } from './bridge/logger';

// Runtime state
interface RuntimeState {
  isRunning: boolean;
  currentScreen: ScreenDefinition | null;
  lastRenderTime: number;
}

const state: RuntimeState = {
  isRunning: false,
  currentScreen: null,
  lastRenderTime: 0,
};

// Kernel interface (can be mock or real)
interface Kernel {
  getCurrentScreen: () => ScreenDefinition;
  processAction: (
    action: UserAction
  ) => ScreenDefinition | Promise<ScreenDefinition>;
}

let kernel: Kernel | null = null;

/**
 * Initialize the runtime
 */
export function initRuntime(kernelImpl: Kernel): void {
  logger.info('Initializing AIOS runtime');

  kernel = kernelImpl;

  // Initialize display
  initDisplay();

  // Get initial screen from kernel
  state.currentScreen = kernel.getCurrentScreen();

  // Initialize input with action handler
  initInput(handleUserAction, {
    focusId: state.currentScreen.meta?.focusId,
  });

  // Setup signal handlers
  setupSignalHandlers();

  logger.info('Runtime initialized');
}

/**
 * Start the main event loop
 */
export function startRuntime(): void {
  if (!kernel) {
    throw new Error('Runtime not initialized. Call initRuntime() first.');
  }

  logger.info('Starting AIOS runtime loop');
  state.isRunning = true;

  // Initial render
  renderCurrentScreen();

  // The input handler is now async (event-based)
  // The loop continues via the handleUserAction callback
  logger.debug('Runtime loop started - waiting for input events');
}

/**
 * Stop the runtime
 */
export function stopRuntime(): void {
  logger.info('Stopping AIOS runtime');
  state.isRunning = false;

  cleanupInput();
  cleanupDisplay();
}

/**
 * Handle user actions from input handler
 */
async function handleUserAction(action: UserAction): Promise<void> {
  if (!state.isRunning || !kernel) {
    return;
  }

  const startTime = Date.now();
  logger.debug('Handling user action:', action);

  try {
    // Process action through kernel (supports both sync and async)
    const result = kernel.processAction(action);
    state.currentScreen = await result;

    // Update focus if specified
    if (state.currentScreen.meta?.focusId) {
      setFocusId(state.currentScreen.meta.focusId);
    }

    // Re-render
    renderCurrentScreen();

    // Log performance
    const elapsed = Date.now() - startTime;
    logger.debug(`Action processed in ${elapsed}ms`);

    // Warn if latency exceeds 50ms threshold
    if (elapsed > 50) {
      logger.warn(`High latency detected: ${elapsed}ms (threshold: 50ms)`);
    }
  } catch (error) {
    logger.error('Error processing user action:', error);
  }
}

/**
 * Render the current screen to the terminal
 */
function renderCurrentScreen(): void {
  if (!state.currentScreen) {
    logger.error('Cannot render: no current screen');
    return;
  }

  const startTime = Date.now();

  // Render to snapshot using the renderer
  const snapshot = renderToSnapshot(state.currentScreen, { stripAnsi: true });

  // Display the snapshot
  renderSnapshot(snapshot);

  state.lastRenderTime = Date.now() - startTime;
  logger.debug(`Screen rendered in ${state.lastRenderTime}ms`);
}

/**
 * Setup signal handlers for clean shutdown
 */
function setupSignalHandlers(): void {
  const shutdown = (signal: string) => {
    logger.info(`Received ${signal}, shutting down...`);
    stopRuntime();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // Handle uncaught exceptions
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception in runtime:', err);
    stopRuntime();
    process.exit(1);
  });

  // Handle unhandled rejections
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection in runtime:', reason);
  });
}

/**
 * Get current runtime statistics
 */
export function getRuntimeStats(): {
  isRunning: boolean;
  lastRenderTime: number;
  currentScreenId: string | null;
} {
  return {
    isRunning: state.isRunning,
    lastRenderTime: state.lastRenderTime,
    currentScreenId: state.currentScreen?.screenId || null,
  };
}
