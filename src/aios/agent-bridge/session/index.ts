/**
 * AIOS Agent Bridge Session Module
 *
 * Provides session lifecycle management with pooling, caching, and batch queries.
 */

export {
  SessionPoolManager,
  type SessionManagerConfig,
  type SessionMetrics,
  type PoolStats,
} from './manager';

// Backwards-compatible alias
export { SessionPoolManager as SessionManager } from './manager';

export { SessionPoolManager as default } from './manager';
