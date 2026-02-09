/**
 * AIOS Agent Bridge - Cache Layer
 *
 * Provides LRU caching with TTL support for DevTools data.
 *
 * @example
 * ```typescript
 * import { DevToolsCache, SMART_TTL, LRUCache } from '@/aios/agent-bridge/cache';
 *
 * const cache = new DevToolsCache(sessionManager);
 *
 * // Get cached performance data
 * const perf = await cache.getPerformance(sessionId, () => fetchPerformance());
 *
 * // Use smart TTL for different data types
 * const traces = await cache.getTraces(sessionId, () => fetchTraces());
 * const roi = await cache.getROI(sessionId, () => fetchROI());
 *
 * // Invalidate when session updates
 * cache.invalidate(sessionId);
 * ```
 */

// LRU Cache
export { LRUCache, type LRUCacheConfig, type LRUCacheStats } from './lru';

// DevTools Cache
export {
  DevToolsCache,
  SMART_TTL,
  DEFAULT_DEVTOOLS_CACHE_CONFIG,
  type CacheConfig,
  type CacheStats,
} from './devtools';

// Default export
export { DevToolsCache as default } from './devtools';
