/**
 * AIOS Bridge Types
 * Type definitions for the Kernel-Renderer bridge layer.
 */

import type { ISession } from '../protocol/core';
import type { InMemorySessionStore } from '../kernel';

/**
 * Configuration options for KernelBridge.
 */
export interface KernelBridgeConfig {
  /** Agent configuration */
  agent?: Record<string, unknown>;
  /** Use mini renderer (30x20) instead of standard (80x24) */
  useMiniRenderer?: boolean;
  /** Custom session store (defaults to InMemorySessionStore) */
  sessionStore?: InMemorySessionStore;
  /** Session TTL in milliseconds (default: 1 hour) */
  sessionTtlMs?: number;
}

/**
 * Options for processing user input.
 */
export interface ProcessInputOptions {
  /** Stream intermediate frames during processing */
  streamFrames?: boolean;
  /** Context to pass to the agent */
  context?: Record<string, any>;
}

/**
 * Result of processing user input.
 */
export interface ProcessInputResult {
  /** Readable stream of ANSI chunks */
  stream: ReadableStream<Uint8Array>;
  /** Session information */
  session: ISession;
}

/**
 * Result of streaming user input processing.
 */
export interface ProcessInputStreamResult {
  /** Readable stream of ANSI chunks with real-time updates */
  stream: ReadableStream<Uint8Array>;
  /** Session information */
  session: ISession;
  /** Promise that resolves when streaming is complete */
  completed: Promise<ISession>;
}

/**
 * ANSI frame for streaming display.
 */
export interface Frame {
  /** ANSI string representation of the frame */
  ansi: string;
  /** Timestamp when frame was generated */
  timestamp: number;
  /** Frame type */
  type: 'thinking' | 'update' | 'final' | 'error';
}

/**
 * Server renderer configuration.
 */
export interface ServerRendererConfig {
  /** Terminal width in columns */
  width: number;
  /** Terminal height in rows */
  height: number;
}
