/**
 * AIOS Agent Bridge Session Module
 *
 * Provides session lifecycle management with pooling, caching, and batch queries.
 */

export {
  SessionManager,
  type SessionManagerConfig,
  type SessionMetrics,
  type PoolStats,
} from './manager';

export { SessionManager as default } from './manager';
