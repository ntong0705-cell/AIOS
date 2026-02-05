#!/usr/bin/env node
/**
 * AIOS Main Entry Point
 * Application entry point - initializes and starts the AIOS runtime.
 */

import { initRuntime, startRuntime } from './runtime';
import { AIOSKernel, createKernelFromEnv } from './kernel/index';
import { logger } from './bridge/logger';

// Version info
const VERSION = '1.0.0';

/**
 * Main entry point
 */
async function main(): Promise<void> {
  // Log startup
  logger.info('='.repeat(50));
  logger.info(`AIOS System Bridge v${VERSION}`);
  logger.info('='.repeat(50));

  // Create AIOS Kernel from environment
  // Uses OPENAI_API_KEY and AIOS_MODEL env vars
  const kernel = createKernelFromEnv();

  // Initialize and start runtime
  initRuntime(kernel);
  startRuntime();

  // The runtime is now running and handling input events
  // This line is only reached after the runtime stops
  logger.info('AIOS runtime stopped');
}

// Run main
main().catch((error) => {
  logger.error('Fatal error in main:', error);
  process.exit(1);
});
