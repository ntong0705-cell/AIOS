/**
 * AIOS Agent Bridge - LRU Cache Implementation
 *
 * Generic LRU (Least Recently Used) cache with O(1) get/set operations,
 * configurable max size, and optional TTL support per entry.
 */

/**
 * Configuration options for LRUCache
 */
export interface LRUCacheConfig {
  /** Maximum number of entries in the cache */
  maxSize: number;
  /** Default TTL in milliseconds (0 = no TTL) */
  defaultTtlMs?: number;
  /** Enable debug logging */
  debug?: boolean;
}

/**
 * Cache entry metadata
 */
interface CacheEntry<V> {
  value: V;
  expiresAt: number; // 0 = no expiration
  size: number; // Estimated size in bytes
}

/**
 * LRU Cache statistics
 */
export interface LRUCacheStats {
  /** Current number of entries */
  size: number;
  /** Maximum allowed entries */
  maxSize: number;
  /** Total number of cache hits */
  hits: number;
  /** Total number of cache misses */
  misses: number;
  /** Cache hit rate (0.0 - 1.0) */
  hitRate: number;
  /** Total number of evictions */
  evictions: number;
  /** Current estimated memory usage in bytes */
  memoryUsage: number;
  /** Number of expired entries removed */
  expired: number;
}

/**
 * Generic LRU (Least Recently Used) Cache implementation.
 *
 * Features:
 * - O(1) get and set operations using Map
 * - Configurable maximum size with LRU eviction
 * - Optional TTL (Time To Live) support per entry
 * - Memory usage tracking
 * - Comprehensive statistics
 *
 * @example
 * ```typescript
 * const cache = new LRUCache<string, UserData>({ maxSize: 1000, defaultTtlMs: 5000 });
 * cache.set('user:123', userData, { ttlMs: 10000 });
 * const data = cache.get('user:123');
 * ```
 */
export class LRUCache<K, V> {
  private cache: Map<K, CacheEntry<V>>;
  private config: Required<LRUCacheConfig>;
  private hits = 0;
  private misses = 0;
  private evictions = 0;
  private expired = 0;
  private currentMemoryUsage = 0;

  constructor(config: LRUCacheConfig) {
    this.config = {
      maxSize: config.maxSize,
      defaultTtlMs: config.defaultTtlMs ?? 0,
      debug: config.debug ?? false,
    };
    this.cache = new Map();
  }

  /**
   * Get a value from the cache.
   * Updates access order (marks as recently used).
   *
   * @param key The cache key
   * @returns The cached value or undefined if not found/expired
   */
  get(key: K): V | undefined {
    const entry = this.cache.get(key);

    if (!entry) {
      this.misses++;
      return undefined;
    }

    // Check if entry has expired
    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      this.currentMemoryUsage -= entry.size;
      this.expired++;
      this.misses++;
      return undefined;
    }

    // Move to end (most recently used)
    this.cache.delete(key);
    this.cache.set(key, entry);

    this.hits++;
    return entry.value;
  }

  /**
   * Set a value in the cache.
   * If the cache is at max capacity, evicts the least recently used entry.
   *
   * @param key The cache key
   * @param value The value to cache
   * @param options Optional TTL for this specific entry
   * @returns true if set successfully, false if evicted due to size constraints
   */
  set(key: K, value: V, options?: { ttlMs?: number }): boolean {
    const ttlMs = options?.ttlMs ?? this.config.defaultTtlMs;
    const size = this.estimateSize(value);

    // If single entry exceeds reasonable limit, don't cache it
    if (size > this.getMaxEntrySize()) {
      this.log(`Entry too large (${size} bytes), not caching`);
      return false;
    }

    // Remove existing entry if present
    const existing = this.cache.get(key);
    if (existing) {
      this.cache.delete(key);
      this.currentMemoryUsage -= existing.size;
    }

    // Evict entries if necessary to make room
    while (this.cache.size >= this.config.maxSize ||
           (this.currentMemoryUsage + size > this.getMaxMemoryUsage() && this.cache.size > 0)) {
      const evicted = this.evictLRU();
      if (!evicted) break;
    }

    // Check if we can add the new entry
    if (this.cache.size >= this.config.maxSize) {
      this.log('Cache full, cannot add entry');
      return false;
    }

    const entry: CacheEntry<V> = {
      value,
      expiresAt: ttlMs > 0 ? Date.now() + ttlMs : 0,
      size,
    };

    this.cache.set(key, entry);
    this.currentMemoryUsage += size;

    return true;
  }

  /**
   * Check if a key exists in the cache and is not expired.
   *
   * @param key The cache key
   * @returns true if key exists and is not expired
   */
  has(key: K): boolean {
    const entry = this.cache.get(key);
    if (!entry) return false;

    // Check expiration without modifying access order
    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      return false;
    }

    return true;
  }

  /**
   * Delete a specific entry from the cache.
   *
   * @param key The cache key to delete
   * @returns true if an entry was deleted
   */
  delete(key: K): boolean {
    const entry = this.cache.get(key);
    if (entry) {
      this.cache.delete(key);
      this.currentMemoryUsage -= entry.size;
      return true;
    }
    return false;
  }

  /**
   * Clear all entries from the cache.
   */
  clear(): void {
    this.cache.clear();
    this.currentMemoryUsage = 0;
    this.log('Cache cleared');
  }

  /**
   * Get cache statistics.
   *
   * @returns Current cache statistics
   */
  getStats(): LRUCacheStats {
    const total = this.hits + this.misses;
    return {
      size: this.cache.size,
      maxSize: this.config.maxSize,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? this.hits / total : 0,
      evictions: this.evictions,
      memoryUsage: this.currentMemoryUsage,
      expired: this.expired,
    };
  }

  /**
   * Get all keys in the cache (in LRU order - least recent first).
   * Note: This does not check for expired entries.
   *
   * @returns Array of keys
   */
  keys(): K[] {
    return Array.from(this.cache.keys());
  }

  /**
   * Get the number of entries in the cache.
   */
  get size(): number {
    return this.cache.size;
  }

  /**
   * Reset statistics counters.
   */
  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
    this.expired = 0;
  }

  /**
   * Clean up expired entries.
   *
   * @returns Number of expired entries removed
   */
  cleanupExpired(): number {
    const now = Date.now();
    let removed = 0;

    // Convert to array to avoid MapIterator iteration issues
    const entries = Array.from(this.cache.entries());
    for (const [key, entry] of entries) {
      if (entry.expiresAt > 0 && now > entry.expiresAt) {
        this.cache.delete(key);
        this.currentMemoryUsage -= entry.size;
        this.expired++;
        removed++;
      }
    }

    if (removed > 0) {
      this.log(`Cleaned up ${removed} expired entries`);
    }

    return removed;
  }

  /**
   * Evict the least recently used entry.
   *
   * @returns true if an entry was evicted
   */
  private evictLRU(): boolean {
    const firstKey = this.cache.keys().next().value;
    if (firstKey !== undefined) {
      const entry = this.cache.get(firstKey)!;
      this.cache.delete(firstKey);
      this.currentMemoryUsage -= entry.size;
      this.evictions++;
      this.log(`Evicted key: ${String(firstKey)}`);
      return true;
    }
    return false;
  }

  /**
   * Estimate the memory size of a value in bytes.
   * This is a rough estimation for memory tracking purposes.
   */
  private estimateSize(value: V): number {
    if (value === null || value === undefined) return 8;

    const type = typeof value;
    switch (type) {
      case 'boolean':
        return 4;
      case 'number':
        return 8;
      case 'string':
        return (value as string).length * 2 + 24; // UTF-16 + overhead
      case 'object':
        if (Array.isArray(value)) {
          return value.reduce((sum, item) => sum + this.estimateSize(item), 24);
        }
        // For objects, estimate based on JSON stringification
        try {
          const json = JSON.stringify(value);
          return json.length * 2 + 32;
        } catch {
          return 64; // Default for non-serializable objects
        }
      default:
        return 16;
    }
  }

  /**
   * Get the maximum memory usage limit in bytes.
   * Default: 50MB
   */
  private getMaxMemoryUsage(): number {
    return 50 * 1024 * 1024; // 50MB
  }

  /**
   * Get the maximum size for a single entry.
   * Default: 5MB
   */
  private getMaxEntrySize(): number {
    return 5 * 1024 * 1024; // 5MB
  }

  private log(...args: unknown[]): void {
    if (this.config.debug) {
      console.log('[LRUCache]', ...args);
    }
  }
}

export default LRUCache;
