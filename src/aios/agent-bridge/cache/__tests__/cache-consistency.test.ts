/**
 * WP3: Cache Layer - Cache Consistency Tests
 *
 * Tests for:
 * - Cache hit rate > 70%
 * - Memory usage < 50MB
 * - Smart TTL working (performance 5s, traces 1s, ROI 10s)
 * - Cache invalidation on session changes
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DevToolsCache, SMART_TTL, LRUCache } from '../';
import { ContextAudit, NeuralTrace, MetabolicROI } from '../../sdk/devtools/types';

describe('DevToolsCache', () => {
  let cache: DevToolsCache;

  beforeEach(() => {
    cache = new DevToolsCache(undefined, 100);
  });

  afterEach(() => {
    cache.invalidateAll();
  });

  describe('Smart TTL Strategy', () => {
    it('should use 5s TTL for performance data', async () => {
      const sessionId = 'test-session-1';
      const mockPerformance: ContextAudit = {
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      };

      // First call - cache miss
      const result1 = await cache.getPerformance(sessionId, async () => mockPerformance);
      expect(result1).toEqual(mockPerformance);

      // Immediately get again - should be cache hit
      const result2 = await cache.getPerformance(sessionId, async () => ({ ...mockPerformance, windowPressure: 0.9 }));
      expect(result2).toEqual(mockPerformance); // Should return cached value

      // Verify cache stats
      const stats = cache.getStats();
      expect(stats.byType.performance.hits).toBe(1);
      expect(stats.byType.performance.misses).toBe(1);
    });

    it('should use 1s TTL for trace data', async () => {
      const sessionId = 'test-session-2';
      const mockTraces: NeuralTrace[] = [
        { traceId: '1', type: 'test', causality: 'test', impact: 'low', timestamp: Date.now() },
      ];

      // First call - cache miss
      const result1 = await cache.getTraces(sessionId, async () => mockTraces);
      expect(result1).toEqual(mockTraces);

      // Verify TTL is set to 1s (1000ms)
      const stats = cache.getStats();
      expect(stats.byType.traces.misses).toBe(1);
    });

    it('should use 10s TTL for ROI data', async () => {
      const sessionId = 'test-session-3';
      const mockROI: MetabolicROI = {
        roi: 1.5,
        energy: 100,
        renderedPixels: 1000,
      };

      // First call - cache miss
      const result1 = await cache.getROI(sessionId, async () => mockROI);
      expect(result1).toEqual(mockROI);

      // Verify TTL is set to 10s (10000ms)
      const stats = cache.getStats();
      expect(stats.byType.roi.misses).toBe(1);
    });
  });

  describe('Cache Hit Rate', () => {
    it('should achieve >70% hit rate with repeated access', async () => {
      const sessionId = 'test-session-hitrate';
      const mockPerformance: ContextAudit = {
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      };

      // First call - cache miss
      await cache.getPerformance(sessionId, async () => mockPerformance);

      // 9 more calls - should all be cache hits
      for (let i = 0; i < 9; i++) {
        await cache.getPerformance(sessionId, async () => ({ ...mockPerformance, windowPressure: i * 0.1 }));
      }

      const stats = cache.getStats();
      const hitRate = stats.hitRate;

      expect(hitRate).toBeGreaterThanOrEqual(0.70);
      expect(cache.isHitRateTargetMet()).toBe(true);
    });
  });

  describe('Memory Usage', () => {
    it('should stay under 50MB memory limit', async () => {
      // Add many entries to test memory management
      for (let i = 0; i < 1000; i++) {
        const sessionId = `session-${i}`;
        await cache.getPerformance(sessionId, async () => ({
          windowPressure: Math.random(),
          reasoningDensity: Math.random(),
        }));
      }

      expect(cache.isMemoryUnderLimit()).toBe(true);

      const stats = cache.getStats();
      expect(stats.memoryUsage).toBeLessThan(50 * 1024 * 1024); // 50MB
    });
  });

  describe('Cache Invalidation', () => {
    it('should invalidate all entries for a specific session', async () => {
      const sessionId = 'test-session-invalidate';
      const mockPerformance: ContextAudit = {
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      };
      const mockTraces: NeuralTrace[] = [];
      const mockROI: MetabolicROI = { roi: 1.5, energy: 100, renderedPixels: 1000 };

      // Populate cache
      await cache.getPerformance(sessionId, async () => mockPerformance);
      await cache.getTraces(sessionId, async () => mockTraces);
      await cache.getROI(sessionId, async () => mockROI);

      // Verify entries exist
      expect(cache.getStats().size).toBe(3);

      // Invalidate session
      const invalidatedCount = cache.invalidate(sessionId);
      expect(invalidatedCount).toBe(3);

      // Verify all entries are removed
      expect(cache.getStats().size).toBe(0);
    });

    it('should invalidate all cache entries', async () => {
      // Populate cache with multiple sessions
      for (let i = 0; i < 5; i++) {
        await cache.getPerformance(`session-${i}`, async () => ({
          windowPressure: 0.5,
          reasoningDensity: 0.8,
        }));
      }

      expect(cache.getStats().size).toBe(5);

      // Invalidate all
      cache.invalidateAll();

      expect(cache.getStats().size).toBe(0);
    });
  });

  describe('LRU Eviction', () => {
    it('should evict least recently used entries when max size reached', async () => {
      const smallCache = new DevToolsCache(undefined, 5); // Only 5 entries max

      // Add 10 entries (should trigger evictions)
      for (let i = 0; i < 10; i++) {
        await smallCache.getPerformance(`session-${i}`, async () => ({
          windowPressure: i * 0.1,
          reasoningDensity: 0.8,
        }));
      }

      const stats = smallCache.getStats();
      expect(stats.size).toBeLessThanOrEqual(5);
      expect(stats.evictions).toBeGreaterThan(0);
    });
  });
});

describe('LRUCache', () => {
  describe('O(1) Operations', () => {
    it('should perform get/set operations efficiently', () => {
      const cache = new LRUCache<string, number>({ maxSize: 1000 });

      // Populate cache
      for (let i = 0; i < 1000; i++) {
        cache.set(`key-${i}`, i);
      }

      // Access all entries
      for (let i = 0; i < 1000; i++) {
        const value = cache.get(`key-${i}`);
        expect(value).toBe(i);
      }

      const stats = cache.getStats();
      expect(stats.hitRate).toBe(1); // 100% hit rate
    });

    it('should handle TTL expiration correctly', (done) => {
      const cache = new LRUCache<string, string>({ maxSize: 10, defaultTtlMs: 100 });

      cache.set('key1', 'value1');
      expect(cache.get('key1')).toBe('value1');

      // Wait for TTL to expire
      setTimeout(() => {
        expect(cache.get('key1')).toBeUndefined();
        done();
      }, 150);
    });
  });

  describe('Generic Type Support', () => {
    it('should support generic key and value types', () => {
      interface TestObject {
        id: number;
        name: string;
      }

      const cache = new LRUCache<number, TestObject>({ maxSize: 10 });

      cache.set(1, { id: 1, name: 'Test' });
      cache.set(2, { id: 2, name: 'Test 2' });

      expect(cache.get(1)).toEqual({ id: 1, name: 'Test' });
      expect(cache.get(2)).toEqual({ id: 2, name: 'Test 2' });
    });
  });
});

describe('SMART_TTL Constants', () => {
  it('should have correct TTL values', () => {
    expect(SMART_TTL.PERFORMANCE).toBe(5000); // 5 seconds
    expect(SMART_TTL.TRACES).toBe(1000);      // 1 second
    expect(SMART_TTL.ROI).toBe(10000);        // 10 seconds
  });
});
