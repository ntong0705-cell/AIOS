/**
 * AIOS Session Types
 *
 * Session management type definitions.
 * Extracted from agent.ts for finer-grained module boundaries.
 */

import type { IUIState } from './core';

// ==========================================
// Session Management Types
// ==========================================

/**
 * Options for creating a new session
 */
export interface SessionOptions {
  /** Optional session ID (generated if not provided) */
  id?: string;
  /** Initial UI state */
  initialUI?: IUIState;
  /** Initial context values */
  context?: Record<string, any>;
  /** Initial system mode */
  mode?: import('./core').SystemMode;
  /** Initial metabolism state */
  metabolism?: {
    energy: number;
    heat: number;
    load: number;
  };
}

/** Re-export ISessionStore from stores */
export type { ISessionStore } from '@/services/stores/base';
