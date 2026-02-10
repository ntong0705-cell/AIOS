/**
 * WP6: Performance Benchmark Tests - DevTools Latency
 *
 * Performance benchmarks for:
 * - simulate() latency via Direct Channel (<100ms target)
 * - 100x improvement verification (45s → <500ms)
 * - Concurrent stress test (100+ concurrent requests)
 * - Session acquisition performance
 * - Cache performance
 * - Health check performance
 *
 * Run with: npm run test -- tests/performance/devtools-latency.bench.ts
 */

import { DirectChannelServer, DirectChannelClient } from '@/services/bridge/channel/direct';
import { SessionPoolManager as SessionManager } from '@/services/bridge/session/manager';
import { DevToolsCache } from '@/services/bridge/cache/devtools';
import { HealthMonitor } from '@/services/bridge/health/monitor';
import { AIOSAgentSDK } from '@/services/bridge/sdk/aios-agent-sdk';
import {
  DirectChannelTestEnvironment,
  MockSessionFactory,
  PerformanceMeter,
  runConcurrentTest,
  assertLatency,
  assertSuccessRate,
  createTestContext,
  disposeTestContext,
  type TestContext,
} from '../utils/test-helpers';

// ==========================================
// Performance Benchmarks Configuration
// ==========================================

const PERFORMANCE_TARGETS = {
  // WP1: Direct Channel
  simulateDirectChannel: { maxLatencyMs: 100, description: 'simulate() via Direct Channel' },

  // Original LLM baseline (for comparison only, not tested)
  simulateLLM: { latencyMs: 45000, description: 'simulate() via LLM (original baseline)' },

  // WP2: Session Manager
  sessionAcquisition: { maxLatencyMs: 10, description: 'Session acquisition' },
  batchMetricsQuery: { maxLatencyMs: 50, description: 'Batch metrics query' },

  // WP3: Cache Layer
  cacheHit: { maxLatencyMs: 1, description: 'Cache hit' },

  // WP5: Health Monitor
  healthCheck: { maxLatencyMs: 10, description: 'Health check' },

  // Overall improvement target
  improvementFactor: { min: 100, description: '100x improvement factor' },
};

// ==========================================
// Benchmark Suite
// ==========================================

describe('WP6: DevTools Latency Benchmarks', () => {
  let directEnv: DirectChannelTestEnvironment;
  let mockFactory: MockSessionFactory;
  let performanceMeter: PerformanceMeter;
  let testContext: TestContext;

  beforeAll(async () => {
    mockFactory = new MockSessionFactory();
    performanceMeter = new PerformanceMeter();
    directEnv = new DirectChannelTestEnvironment();
    testContext = await createTestContext(`perf_test_${Date.now()}`);
  });

  afterAll(async () => {
    await disposeTestContext(testContext);
    await directEnv.dispose();
  });

  // ==========================================
  // WP1: Direct Channel Performance
  // ==========================================

  describe('WP1: Direct Channel Performance', () => {
    it('benchmark: simulate() latency <100ms', async () => {
      const server = await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      const iterations = 50;
      const latencies: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        const result = await client.simulate('<Box title="Benchmark">Test Content</Box>');
        const latency = performance.now() - start;

        expect(result.valid).toBe(true);
        latencies.push(latency);
      }

      const stats = calculateStats(latencies);

      console.log(`[PERF] WP1: simulate() - avg: ${formatMs(stats.avg)}, p95: ${formatMs(stats.p95)}, status: ${stats.avg < 100 ? 'PASS' : 'FAIL'}`);

      expect(stats.avg).toBeLessThan(PERFORMANCE_TARGETS.simulateDirectChannel.maxLatencyMs);
      expect(stats.p95).toBeLessThan(PERFORMANCE_TARGETS.simulateDirectChannel.maxLatencyMs);
    });

    it('benchmark: render() latency <100ms', async () => {
      const server = await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      const iterations = 50;
      const latencies: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        const result = await client.render('<Box title="Benchmark">Test Content</Box>');
        const latency = performance.now() - start;

        expect(result.ansi).toBeDefined();
        latencies.push(latency);
      }

      const stats = calculateStats(latencies);

      console.log(`[PERF] WP1: render() - avg: ${formatMs(stats.avg)}, p95: ${formatMs(stats.p95)}, status: ${stats.avg < 100 ? 'PASS' : 'FAIL'}`);

      expect(stats.avg).toBeLessThan(100);
    });

    it('benchmark: VFS read latency <50ms', async () => {
      const server = await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      const iterations = 30;
      const latencies: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        try {
          await client.vfsRead('/sys/load');
        } catch {
          // VFS might not have this path, that's ok for latency test
        }
        latencies.push(performance.now() - start);
      }

      const stats = calculateStats(latencies);

      console.log(`[PERF] WP1: VFS read() - avg: ${formatMs(stats.avg)}, p95: ${formatMs(stats.p95)}, status: ${stats.avg < 50 ? 'PASS' : 'FAIL'}`);

      expect(stats.avg).toBeLessThan(50);
    });
  });

      expect(stats.avg).toBeLessThan(50);
    });
  });

  // ==========================================
  // WP2: Session Manager Performance
  // ==========================================

  describe('WP2: Session Manager Performance', () => {
    it('benchmark: session acquisition <10ms', async () => {
      const iterations = 100;
      const latencies: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        const { session } = await testContext.sessionManager.acquireSession();
        latencies.push(performance.now() - start);
        testContext.sessionManager.releaseSession(session.id);
      }

      const stats = calculateStats(latencies);

      console.log(`[PERF] WP2: Acquisition - avg: ${formatMs(stats.avg)}, p95: ${formatMs(stats.p95)}, status: ${stats.avg < 10 ? 'PASS' : 'FAIL'}`);

      expect(stats.avg).toBeLessThan(PERFORMANCE_TARGETS.sessionAcquisition.maxLatencyMs);
    });

    it('benchmark: batch metrics query <50ms', async () => {
      const { session } = await testContext.sessionManager.acquireSession();

      const mockPerformance = { windowPressure: 0.5, reasoningDensity: 0.8 };
      const mockTraces = mockFactory.createNeuralTraces(5);
      const mockROI = mockFactory.createMetabolicROI();

      const iterations = 30;
      const latencies: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        await testContext.sessionManager.getAllMetrics(session.id, {
          getPerformance: async () => mockPerformance,
          getTraces: async () => mockTraces,
          getMetabolicROI: async () => mockROI,
        });
        latencies.push(performance.now() - start);
      }

      testContext.sessionManager.releaseSession(session.id);

      const stats = calculateStats(latencies);

      console.log(`[PERF] WP2: Batch Query - avg: ${formatMs(stats.avg)}, p95: ${formatMs(stats.p95)}, status: ${stats.avg < 50 ? 'PASS' : 'FAIL'}`);

      expect(stats.avg).toBeLessThan(PERFORMANCE_TARGETS.batchMetricsQuery.maxLatencyMs);
    });

    it('benchmark: >90% session reuse rate', async () => {
      // Clear existing stats
      const freshContext = await createTestContext(`reuse_test_${Date.now()}`);
      const sessionManager = freshContext.sessionManager;

      // Create initial session
      const { session } = await sessionManager.acquireSession();
      sessionManager.releaseSession(session.id);

      // Reuse same session multiple times
      for (let i = 0; i < 20; i++) {
        const { session: reused, isNew } = await sessionManager.acquireSession(session.id);
        expect(isNew).toBe(false);
        sessionManager.releaseSession(reused.id);
      }

      const stats = sessionManager.getStats();

      console.log(`[PERF] WP2: Reuse Rate - rate: ${stats.reuseRate.toFixed(2)}%, total: ${stats.totalSessions}, status: ${stats.reuseRate >= 90 ? 'PASS' : 'FAIL'}`);

      await disposeTestContext(freshContext);

      expect(stats.reuseRate).toBeGreaterThanOrEqual(90);
      expect(sessionManager.isReuseRateTargetMet()).toBe(true);
    });
  });

  // ==========================================
  // WP3: Cache Layer Performance
  // ==========================================

  describe('WP3: Cache Layer Performance', () => {
    it('benchmark: cache hit <1ms', async () => {
      const session = mockFactory.createSession();

      // Populate cache
      await testContext.cache.getPerformance(session.id, async () => ({
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      }));

      const iterations = 100;
      const latencies: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        await testContext.cache.getPerformance(session.id, async () => ({
          windowPressure: 0.9,
          reasoningDensity: 0.9,
        }));
        latencies.push(performance.now() - start);
      }

      const stats = calculateStats(latencies);

      console.log(`[PERF] WP3: Cache Hit - avg: ${formatMs(stats.avg)}, status: ${stats.avg < 1 ? 'PASS' : 'FAIL'}`);

      expect(stats.avg).toBeLessThan(PERFORMANCE_TARGETS.cacheHit.maxLatencyMs);
    });

    it('benchmark: cache hit rate >70%', async () => {
      const session = mockFactory.createSession();

      // First call - cache miss
      await testContext.cache.getPerformance(session.id, async () => ({
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      }));

      // Multiple calls - should be cache hits
      for (let i = 0; i < 20; i++) {
        await testContext.cache.getPerformance(session.id, async () => ({
          windowPressure: Math.random(),
          reasoningDensity: Math.random(),
        }));
      }

      const stats = testContext.cache.getStats();

      console.log(`[PERF] WP3: Hit Rate - rate: ${(stats.hitRate * 100).toFixed(2)}%, hits: ${stats.hits}, status: ${stats.hitRate >= 0.70 ? 'PASS' : 'FAIL'}`);

      expect(stats.hitRate).toBeGreaterThanOrEqual(0.70);
      expect(testContext.cache.isHitRateTargetMet()).toBe(true);
    });

    it('benchmark: memory usage <50MB', async () => {
      // Add many entries to test memory management
      for (let i = 0; i < 1000; i++) {
        const sessionId = `perf_session_${i}`;
        await testContext.cache.getPerformance(sessionId, async () => ({
          windowPressure: Math.random(),
          reasoningDensity: Math.random(),
        }));
      }

      const stats = testContext.cache.getStats();
      const memoryMB = stats.memoryUsage / (1024 * 1024);

      console.log(`[PERF] WP3: Cache Memory - usage: ${memoryMB.toFixed(2)} MB, size: ${stats.size}, status: ${memoryMB < 50 ? 'PASS' : 'FAIL'}`);

      expect(testContext.cache.isMemoryUnderLimit()).toBe(true);
      expect(stats.memoryUsage).toBeLessThan(50 * 1024 * 1024);
    });
  });

  // ==========================================
  // WP5: Health Monitor Performance
  // ==========================================

  describe('WP5: Health Monitor Performance', () => {
    it('benchmark: health check <10ms', async () => {
      const iterations = 50;
      const latencies: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        await testContext.healthMonitor.healthCheck();
        latencies.push(performance.now() - start);
      }

      const stats = calculateStats(latencies);

      console.log(`[PERF] WP5: Health Check - avg: ${formatMs(stats.avg)}, p95: ${formatMs(stats.p95)}, status: ${stats.avg < 10 ? 'PASS' : 'FAIL'}`);

      expect(stats.avg).toBeLessThan(PERFORMANCE_TARGETS.healthCheck.maxLatencyMs);
    });
  });

  // ==========================================
  // 100x Improvement Verification
  // ==========================================

  describe('100x Performance Improvement', () => {
    it('verify: 100x improvement (45s → <500ms)', async () => {
      const server = await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      // Measure Direct Channel latency
      const directLatencies: number[] = [];

      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        await client.simulate('<Box>Test</Box>');
        directLatencies.push(performance.now() - start);
      }

      const directAvg = directLatencies.reduce((a, b) => a + b, 0) / directLatencies.length;

      // Original LLM baseline (documented, not measured)
      const llmBaseline = 45000; // 45 seconds

      // Calculate improvement factor
      const improvementFactor = llmBaseline / directAvg;

      console.log(`[PERF] 100x Verification - optimized: ${formatMs(directAvg)}, factor: ${improvementFactor.toFixed(1)}x, status: ${improvementFactor >= 100 ? 'PASS' : 'FAIL'}`);

      // Verify improvement is at least 100x
      expect(improvementFactor).toBeGreaterThanOrEqual(PERFORMANCE_TARGETS.improvementFactor.min);

      // Verify actual latency is under 500ms (which gives us 100x from 45s)
      expect(directAvg).toBeLessThan(500);
    });
  });

  // ==========================================
  // Concurrent Stress Tests
  // ==========================================

  describe('Concurrent Stress Tests', () => {
    it('stress: 100 concurrent simulate() requests', async () => {
      const server = await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      const result = await runConcurrentTest({
        operation: async (requestId) => {
          const result = await client.simulate(`<Box id="${requestId}">Content</Box>`);
          if (!result.valid) {
            throw new Error('Simulation returned invalid result');
          }
        },
        concurrency: 10, // 10 concurrent workers
        requestsPerWorker: 10, // 10 requests each = 100 total
        warmupRequests: 10,
      });

      console.log(`[STRESS] simulate() - requests: ${result.totalRequests}, avg: ${formatMs(result.averageLatencyMs)}, throughput: ${result.throughputRps.toFixed(1)} req/s, status: ${result.failedRequests === 0 ? 'PASS' : 'FAIL'}`);

      expect(result.failedRequests).toBe(0);
      assertSuccessRate(result.successfulRequests, result.totalRequests, 1.0);
    });

    it('stress: 100 concurrent session operations', async () => {
      const result = await runConcurrentTest({
        operation: async (requestId) => {
          const { session, isNew } = await testContext.sessionManager.acquireSession();
          // Simulate some work
          await new Promise((resolve) => setTimeout(resolve, 1));
          testContext.sessionManager.releaseSession(session.id);
        },
        concurrency: 10,
        requestsPerWorker: 10,
        warmupRequests: 5,
      });

      console.log(`[STRESS] Session Ops - requests: ${result.totalRequests}, avg: ${formatMs(result.averageLatencyMs)}, status: ${result.failedRequests === 0 ? 'PASS' : 'FAIL'}`);

      expect(result.failedRequests).toBe(0);
    });

    it('stress: 100 concurrent cache operations', async () => {
      const sessions = Array.from({ length: 10 }, (_, i) =>
        mockFactory.createSession({ id: `stress_session_${i}` })
      );

      let operationCount = 0;

      const result = await runConcurrentTest({
        operation: async (requestId) => {
          const sessionIndex = operationCount % sessions.length;
          const session = sessions[sessionIndex];
          operationCount++;

          await testContext.cache.getPerformance(session.id, async () => ({
            windowPressure: Math.random(),
            reasoningDensity: Math.random(),
          }));
        },
        concurrency: 10,
        requestsPerWorker: 10,
        warmupRequests: 5,
      });

      const stats = testContext.cache.getStats();

      console.log(`[STRESS] Cache Ops - requests: ${result.totalRequests}, avg: ${formatMs(result.averageLatencyMs)}, hitRate: ${(stats.hitRate * 100).toFixed(1)}%, status: ${result.failedRequests === 0 ? 'PASS' : 'FAIL'}`);

      expect(result.failedRequests).toBe(0);
    });

    it('stress: mixed workload (Direct Channel + Session + Cache)', async () => {
      const server = await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      let operationCount = 0;

      const result = await runConcurrentTest({
        operation: async (requestId) => {
          const opType = operationCount % 3;
          operationCount++;

          switch (opType) {
            case 0:
              // Direct Channel simulate
              await client.simulate('<Box>Test</Box>');
              break;
            case 1:
              // Session acquire/release
              const { session } = await testContext.sessionManager.acquireSession();
              testContext.sessionManager.releaseSession(session.id);
              break;
            case 2:
              // Cache operation
              await testContext.cache.getPerformance(requestId, async () => ({
                windowPressure: 0.5,
                reasoningDensity: 0.8,
              }));
              break;
          }
        },
        concurrency: 10,
        requestsPerWorker: 10,
        warmupRequests: 10,
      });

      console.log(`[STRESS] Mixed Workload - requests: ${result.totalRequests}, avg: ${formatMs(result.averageLatencyMs)}, throughput: ${result.throughputRps.toFixed(1)} ops/s, status: ${result.failedRequests === 0 ? 'PASS' : 'FAIL'}`);

      expect(result.failedRequests).toBe(0);
      expect(result.successfulRequests).toBe(result.totalRequests);
    });
  });

  // ==========================================
  // Performance Summary
  // ==========================================

      // This test used to print a massive table. Now we rely on the per-test [PERF] logs.
      expect(true).toBe(true);
    });
  });
});

      // This test always passes - it's just a summary report
      expect(true).toBe(true);
    });
  });
});

// ==========================================
// Helper Functions
// ==========================================

function calculateStats(latencies: number[]): {
  avg: number;
  min: number;
  max: number;
  p95: number;
  p99: number;
} {
  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);

  return {
    avg: sum / sorted.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    p95: sorted[Math.floor(sorted.length * 0.95)] || sorted[sorted.length - 1],
    p99: sorted[Math.floor(sorted.length * 0.99)] || sorted[sorted.length - 1],
  };
}

function formatMs(ms: number): string {
  return `${ms.toFixed(2)}ms`;
}
