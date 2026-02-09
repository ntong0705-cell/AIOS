/**
 * AIOS Agent Bridge - DevTools Cache
 *
 * DevTools-specific caching layer with smart TTL strategies,
 * session-aware invalidation, and LRU eviction for memory protection.
 *
 * Features:
 * - Smart TTL strategy based on data type
 * - Session-aware cache invalidation
 * - Memory limit protection with LRU eviction
 * - Integration with SessionManager for consistency
 * - Cache hit rate tracking (>70% target)
 */

import { LRUCache, LRUCacheStats } from './lru';
import type { SessionPoolManager as SessionManager } from '../session/manager';
import type { ContextAudit, NeuralTrace, MetabolicROI } from '../sdk/devtools/types';

// ==========================================
// Types & Interfaces
// ==========================================

/**
 * Configuration for cache entries
 */
export interface CacheConfig {
  /** Time to live in milliseconds */
  ttl: number;
  /** Maximum number of entries */
  maxSize: number;
}

/**
 * DevTools cache statistics
 */
export interface CacheStats extends LRUCacheStats {
  /** Number of invalidations by session */
  sessionInvalidations: number;
  /** Number of total invalidations */
  totalInvalidations: number;
  /** Cache type breakdown */
  byType: {
    performance: { hits: number; misses: number };
    traces: { hits: number; misses: number };
    roi: { hits: number; misses: number };
  };
}

/**
 * Cache entry types for DevTools data
 */
type CacheEntryType = 'performance' | 'traces' | 'roi';

/**
 * Cached DevTools data union type
 */
type CachedData = ContextAudit | NeuralTrace[] | MetabolicROI;

/**
 * Factory function for cache misses
 */
type DataFactory<T> = () => Promise<T>;

// ==========================================
// Smart TTL Configuration
// ==========================================

/**
 * Smart TTL strategy for different data types:
 * - Performance data: 5s TTL (changes relatively slowly)
 * - Trace data: 1s TTL (changes frequently)
 * - ROI data: 10s TTL (relatively stable)
 */
export const SMART_TTL = {
  /** Performance data TTL: 5 seconds */
  PERFORMANCE: 5000,
  /** Trace data TTL: 1 second */
  TRACES: 1000,
  /** ROI data TTL: 10 seconds */
  ROI: 10000,
} as const;

/**
 * Default cache configuration for DevTools
 */
export const DEFAULT_DEVTOOLS_CACHE_CONFIG: CacheConfig = {
  ttl: SMART_TTL.PERFORMANCE,
  maxSize: 1000, // Max 1000 entries across all sessions
};

// ==========================================
// DevTools Cache Implementation
// ==========================================

/**
 * DevToolsCache provides intelligent caching for DevTools data.
 *
 * Features:
 * - Smart TTL based on data volatility
 * - Session-aware cache keys for isolation
 * - Automatic invalidation on session updates
 * - Memory protection with LRU eviction
 * - Hit rate tracking (>70% target)
 *
 * @example
 * ```typescript
 * const cache = new DevToolsCache(sessionManager);
 *
 * // Get performance data with smart caching
 * const performance = await cache.get(
 *   sessionId,
 *   'performance',
 *   () => fetchPerformance(sessionId),
 *   { ttl: SMART_TTL.PERFORMANCE, maxSize: 100 }
 * );
 *
 * // Invalidate when session updates
 * cache.invalidate(sessionId);
 * ```
 */
export class DevToolsCache {
  private cache: LRUCache<string, CachedData>;
  private sessionManager?: SessionManager;
  private sessionInvalidations = 0;
  private totalInvalidations = 0;

  // Track hits/misses by type
  private typeStats = {
    performance: { hits: 0, misses: 0 },
    traces: { hits: 0, misses: 0 },
    roi: { hits: 0, misses: 0 },
  };

  constructor(sessionManager?: SessionManager, maxSize = 1000) {
    this.sessionManager = sessionManager;
    this.cache = new LRUCache<string, CachedData>({
      maxSize,
      defaultTtlMs: SMART_TTL.PERFORMANCE,
      debug: false,
    });
  }

  /**
   * Get data from cache or fetch using factory function.
   *
   * @param sessionId The session ID for cache key namespacing
   * @param type The type of data being cached
   * @param factory Factory function to fetch data on cache miss
   * @param config Cache configuration (uses smart defaults if not provided)
   * @returns The cached or fetched data
   *
   * @example
   * ```typescript
   * const data = await cache.get(
   *   'sess_abc123',
   *   'performance',
   *   () => fetchPerformance('sess_abc123'),
   *   { ttl: 5000, maxSize: 100 }
   * );
   * ```
   */
  async get<T extends CachedData>(
    sessionId: string,
    type: CacheEntryType,
    factory: DataFactory<T>,
    config?: Partial<CacheConfig>
  ): Promise<T> {
    const key = this.buildKey(sessionId, type);

    // Try to get from cache
    const cached = this.cache.get(key);
    if (cached !== undefined) {
      this.typeStats[type].hits++;
      return cached as T;
    }

    // Cache miss - fetch data
    this.typeStats[type].misses++;
    const data = await factory();

    // Determine TTL based on type and config
    const ttl = config?.ttl ?? this.getDefaultTtl(type);

    // Store in cache
    this.cache.set(key, data, { ttlMs: ttl });

    return data;
  }

  /**
   * Get performance data with smart caching.
   * Uses 5s TTL by default.
   *
   * @param sessionId The session ID
   * @param factory Factory function to fetch performance data
   * @param customTtl Optional custom TTL (defaults to 5s)
   * @returns Performance data
   */
  async getPerformance(
    sessionId: string,
    factory: DataFactory<ContextAudit>,
    customTtl?: number
  ): Promise<ContextAudit> {
    return this.get(sessionId, 'performance', factory, {
      ttl: customTtl ?? SMART_TTL.PERFORMANCE,
    });
  }

  /**
   * Get trace data with smart caching.
   * Uses 1s TTL by default (frequently changing).
   *
   * @param sessionId The session ID
   * @param factory Factory function to fetch trace data
   * @param customTtl Optional custom TTL (defaults to 1s)
   * @returns Trace data
   */
  async getTraces(
    sessionId: string,
    factory: DataFactory<NeuralTrace[]>,
    customTtl?: number
  ): Promise<NeuralTrace[]> {
    return this.get(sessionId, 'traces', factory, {
      ttl: customTtl ?? SMART_TTL.TRACES,
    });
  }

  /**
   * Get ROI data with smart caching.
   * Uses 10s TTL by default (relatively stable).
   *
   * @param sessionId The session ID
   * @param factory Factory function to fetch ROI data
   * @param customTtl Optional custom TTL (defaults to 10s)
   * @returns ROI data
   */
  async getROI(
    sessionId: string,
    factory: DataFactory<MetabolicROI>,
    customTtl?: number
  ): Promise<MetabolicROI> {
    return this.get(sessionId, 'roi', factory, {
      ttl: customTtl ?? SMART_TTL.ROI,
    });
  }

  /**
   * Invalidate all cache entries for a specific session.
   * Call this when session data is updated.
   *
   * @param sessionId The session ID to invalidate
   * @returns Number of entries invalidated
   */
  invalidate(sessionId: string): number {
    const keysToDelete: string[] = [];

    // Find all keys for this session
    for (const key of this.cache.keys()) {
      if (key.startsWith(`${sessionId}:`)) {
        keysToDelete.push(key);
      }
    }

    // Delete all matching entries
    for (const key of keysToDelete) {
      this.cache.delete(key);
    }

    this.sessionInvalidations++;
    this.totalInvalidations += keysToDelete.length;

    return keysToDelete.length;
  }

  /**
   * Invalidate all cache entries.
   */
  invalidateAll(): void {
    this.cache.clear();
    this.totalInvalidations++;
  }

  /**
   * Get cache statistics including hit rates by type.
   *
   * @returns Comprehensive cache statistics
   */
  getStats(): CacheStats {
    const baseStats = this.cache.getStats();

    return {
      ...baseStats,
      sessionInvalidations: this.sessionInvalidations,
      totalInvalidations: this.totalInvalidations,
      byType: { ...this.typeStats },
    };
  }

  /**
   * Check if cache hit rate target (>70%) is being met.
   *
   * @returns true if hit rate >= 70%
   */
  isHitRateTargetMet(): boolean {
    const stats = this.cache.getStats();
    return stats.hitRate >= 0.70;
  }

  /**
   * Get hit rate for a specific data type.
   *
   * @param type The data type
   * @returns Hit rate (0.0 - 1.0)
   */
  getHitRateByType(type: CacheEntryType): number {
    const stats = this.typeStats[type];
    const total = stats.hits + stats.misses;
    return total > 0 ? stats.hits / total : 0;
  }

  /**
   * Reset all statistics counters.
   */
  resetStats(): void {
    this.cache.resetStats();
    this.sessionInvalidations = 0;
    this.totalInvalidations = 0;
    this.typeStats = {
      performance: { hits: 0, misses: 0 },
      traces: { hits: 0, misses: 0 },
      roi: { hits: 0, misses: 0 },
    };
  }

  /**
   * Clean up expired entries.
   *
   * @returns Number of entries cleaned up
   */
  cleanup(): number {
    return this.cache.cleanupExpired();
  }

  /**
   * Get current memory usage estimate.
   *
   * @returns Memory usage in bytes
   */
  getMemoryUsage(): number {
    return this.cache.getStats().memoryUsage;
  }

  /**
   * Check if memory usage is under the 50MB limit.
   *
   * @returns true if under limit
   */
  isMemoryUnderLimit(): boolean {
    return this.getMemoryUsage() < 50 * 1024 * 1024;
  }

  /**
   * Build a cache key with session namespace.
   */
  private buildKey(sessionId: string, type: CacheEntryType): string {
    return `${sessionId}:${type}`;
  }

  /**
   * Get default TTL based on data type.
   */
  private getDefaultTtl(type: CacheEntryType): number {
    switch (type) {
      case 'performance':
        return SMART_TTL.PERFORMANCE;
      case 'traces':
        return SMART_TTL.TRACES;
      case 'roi':
        return SMART_TTL.ROI;
      default:
        return SMART_TTL.PERFORMANCE;
    }
  }
}

export default DevToolsCache;
