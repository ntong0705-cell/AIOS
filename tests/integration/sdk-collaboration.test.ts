/**
 * WP6: Integration Tests - SDK Collaboration
 *
 * End-to-end tests for all WP integrations:
 * - WP1: Direct Channel integration
 * - WP2: Session Manager integration
 * - WP3: Cache Layer integration
 * - WP4: Structured Receipt parsing
 * - WP5: Health Monitor integration
 *
 * Tests verify all components work together correctly.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AIOSAgentSDK } from '@/aios/agent-bridge/sdk/aios-agent-sdk';
import { SessionManager } from '@/aios/agent-bridge/session/manager';
import { DevToolsCache, SMART_TTL } from '@/aios/agent-bridge/cache/devtools';
import { HealthMonitor } from '@/aios/agent-bridge/health/monitor';
import {
  DirectChannelServer,
  DirectChannelClient,
} from '@/aios/agent-bridge/channel/direct';
import { isStructuredReceipt, type StructuredReceipt } from '@/aios/protocol/core';
import type { ContextAudit, NeuralTrace, MetabolicROI } from '@/aios/agent-bridge/sdk/devtools/types';
import {
  createTestContext,
  disposeTestContext,
  DirectChannelTestEnvironment,
  MockSessionFactory,
  PerformanceMeter,
  runConcurrentTest,
  assertLatency,
  assertSuccessRate,
  type TestContext,
} from '../utils/test-helpers';

// ==========================================
// Test Setup
// ==========================================

describe('WP6: SDK Collaboration Integration Tests', () => {
  let testContext: TestContext;
  let directEnv: DirectChannelTestEnvironment;
  let mockFactory: MockSessionFactory;
  let performanceMeter: PerformanceMeter;

  beforeEach(async () => {
    mockFactory = new MockSessionFactory();
    performanceMeter = new PerformanceMeter();
    directEnv = new DirectChannelTestEnvironment(`test_aios_bus_${Date.now()}`);
    testContext = await createTestContext(`test_aios_bus_${Date.now()}`);
  });

  afterEach(async () => {
    await disposeTestContext(testContext);
    await directEnv.dispose();
    performanceMeter.reset();
    mockFactory.reset();
  });

  // ==========================================
  // WP1 + WP2: Direct Channel + Session Manager
  // ==========================================

  describe('WP1 + WP2: Direct Channel + Session Manager', () => {
    it('should integrate Direct Channel with Session Manager', async () => {
      // Start Direct Channel server
      const server = await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      // Register Direct Channel with Session Manager
      testContext.healthMonitor.setDirectChannel(client);

      // Create a session through Session Manager
      const { session, isNew } = await testContext.sessionManager.acquireSession();

      expect(isNew).toBe(true);
      expect(session.id).toBeDefined();
      expect(session.mode.type).toBe('BOOT');

      // Verify session is tracked
      const stats = testContext.sessionManager.getStats();
      expect(stats.totalSessions).toBe(1);

      // Clean up
      testContext.sessionManager.releaseSession(session.id);
    });

    it('should maintain session state across Direct Channel operations', async () => {
      await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      // Acquire session
      const { session } = await testContext.sessionManager.acquireSession();

      // Perform Direct Channel operation with session context
      const tml = '<Box title="Test">Content</Box>';
      const result = await client.simulate(tml);

      expect(result.valid).toBe(true);
      expect(result.metrics).toBeDefined();

      // Session should still be valid
      const retrievedSession = await testContext.sessionManager.getSession(session.id);
      expect(retrievedSession).toBeDefined();
      expect(retrievedSession?.id).toBe(session.id);

      testContext.sessionManager.releaseSession(session.id);
    });

    it('should achieve <100ms latency for simulate() via Direct Channel', async () => {
      await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      const { latencyMs } = await performanceMeter.measure('simulate', async () => {
        return client.simulate('<Box>Test</Box>');
      });

      assertLatency(latencyMs, 100, 'simulate() via Direct Channel');
      expect(latencyMs).toBeLessThan(100);
    });
  });

  // ==========================================
  // WP2 + WP3: Session Manager + Cache
  // ==========================================

  describe('WP2 + WP3: Session Manager + Cache Layer', () => {
    it('should use cache for session metrics batch queries', async () => {
      // Create mock session
      const session = mockFactory.createSession();
      const { session: acquiredSession } = await testContext.sessionManager.acquireSession(session.id);

      // Mock metrics data
      const mockPerformance: ContextAudit = {
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      };
      const mockTraces: NeuralTrace[] = mockFactory.createNeuralTraces(3);
      const mockROI: MetabolicROI = mockFactory.createMetabolicROI();

      // First batch query - cache miss
      const metrics1 = await testContext.sessionManager.getAllMetrics(acquiredSession.id, {
        getPerformance: async () => mockPerformance,
        getTraces: async () => mockTraces,
        getMetabolicROI: async () => mockROI,
      });

      expect(metrics1.cached).toBe(false);
      expect(metrics1.performance).toEqual(mockPerformance);

      // Second batch query - should be cache hit
      const metrics2 = await testContext.sessionManager.getAllMetrics(acquiredSession.id, {
        getPerformance: async () => ({ ...mockPerformance, windowPressure: 0.9 }),
        getTraces: async () => [...mockTraces, { traceId: 'new', type: 'test', causality: 'new', impact: 'high', timestamp: Date.now() }],
        getMetabolicROI: async () => ({ ...mockROI, roi: 2.0 }),
      });

      expect(metrics2.cached).toBe(true);
      expect(metrics2.performance).toEqual(mockPerformance); // Should return cached value

      // Verify cache stats
      const stats = testContext.sessionManager.getStats();
      expect(stats.cacheHitRate).toBeGreaterThan(0);

      testContext.sessionManager.releaseSession(acquiredSession.id);
    });

    it('should achieve >70% cache hit rate with repeated access', async () => {
      const session = mockFactory.createSession();
      const { session: acquiredSession } = await testContext.sessionManager.acquireSession(session.id);

      const mockPerformance: ContextAudit = { windowPressure: 0.5, reasoningDensity: 0.8 };

      // First call - cache miss
      await testContext.cache.getPerformance(acquiredSession.id, async () => mockPerformance);

      // 9 more calls - should be cache hits
      for (let i = 0; i < 9; i++) {
        await testContext.cache.getPerformance(acquiredSession.id, async () => ({
          ...mockPerformance,
          windowPressure: i * 0.1,
        }));
      }

      const stats = testContext.cache.getStats();
      expect(stats.hitRate).toBeGreaterThanOrEqual(0.70);
      expect(testContext.cache.isHitRateTargetMet()).toBe(true);

      testContext.sessionManager.releaseSession(acquiredSession.id);
    });

    it('should use smart TTL strategy for different data types', async () => {
      const session = mockFactory.createSession();

      // Test performance TTL (5s)
      await testContext.cache.getPerformance(session.id, async () => ({
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      }));

      // Test traces TTL (1s)
      await testContext.cache.getTraces(session.id, async () => mockFactory.createNeuralTraces(3));

      // Test ROI TTL (10s)
      await testContext.cache.getROI(session.id, async () => mockFactory.createMetabolicROI());

      const stats = testContext.cache.getStats();
      expect(stats.byType.performance.misses).toBe(1);
      expect(stats.byType.traces.misses).toBe(1);
      expect(stats.byType.roi.misses).toBe(1);
    });
  });

  // ==========================================
  // WP4: Structured Receipt Parsing
  // ==========================================

  describe('WP4: Structured Receipt Parsing', () => {
    it('should parse new format receipts with data field', () => {
      const receipt: StructuredReceipt = {
        mailId: 'mail_123',
        sessionId: 'sess_456',
        success: true,
        data: { status: 'ok', items: ['a', 'b', 'c'] },
        timestamp: Date.now(),
        status: 'completed',
      };

      const result = testContext.sdk.parseReceipt<{ status: string; items: string[] }>(receipt);

      expect(result.success).toBe(true);
      expect(result.isLegacyFormat).toBe(false);
      expect(result.data).toEqual({ status: 'ok', items: ['a', 'b', 'c'] });
    });

    it('should parse legacy format receipts with Markdown content', () => {
      const receipt = {
        mailId: 'mail_123',
        sessionId: 'sess_456',
        success: true,
        content: '```json\n{"status": "ok", "count": 42}\n```',
        timestamp: Date.now(),
      };

      const result = testContext.sdk.parseReceipt<{ status: string; count: number }>(receipt);

      expect(result.success).toBe(true);
      expect(result.isLegacyFormat).toBe(true);
      expect(result.data).toEqual({ status: 'ok', count: 42 });
    });

    it('should parse legacy format receipts with plain JSON content', () => {
      const receipt = {
        mailId: 'mail_123',
        sessionId: 'sess_456',
        success: true,
        content: '{"result": "success", "value": 123}',
        timestamp: Date.now(),
      };

      const result = testContext.sdk.parseReceipt<{ result: string; value: number }>(receipt);

      expect(result.success).toBe(true);
      expect(result.isLegacyFormat).toBe(true);
      expect(result.data).toEqual({ result: 'success', value: 123 });
    });

    it('should handle failed receipts', () => {
      const receipt: StructuredReceipt = {
        mailId: 'mail_123',
        sessionId: 'sess_456',
        success: false,
        error: 'Processing failed',
        timestamp: Date.now(),
        status: 'failed',
      };

      const result = testContext.sdk.parseReceipt(receipt);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Processing failed');
    });

    it('should identify structured receipts using type guard', () => {
      const structuredReceipt: StructuredReceipt = {
        mailId: 'mail_123',
        sessionId: 'sess_456',
        success: true,
        data: { test: true },
        timestamp: Date.now(),
      };

      const legacyReceipt = {
        mailId: 'mail_123',
        sessionId: 'sess_456',
        success: true,
        content: 'legacy content',
        timestamp: Date.now(),
      };

      expect(isStructuredReceipt(structuredReceipt)).toBe(true);
      expect(isStructuredReceipt(legacyReceipt)).toBe(true); // Has required fields
      expect(isStructuredReceipt({})).toBe(false);
      expect(isStructuredReceipt(null)).toBe(false);
    });
  });

  // ==========================================
  // WP5: Health Monitor Integration
  // ==========================================

  describe('WP5: Health Monitor Integration', () => {
    it('should track all component health statuses', async () => {
      // Register components
      testContext.healthMonitor.registerComponent('testComponent1', {
        name: 'testComponent1',
        status: 'healthy',
        operational: true,
        errorCount: 0,
        lastCheck: Date.now(),
      });

      testContext.healthMonitor.registerComponent('testComponent2', {
        name: 'testComponent2',
        status: 'healthy',
        operational: true,
        errorCount: 0,
        lastCheck: Date.now(),
      });

      // Perform health check
      const health = await testContext.healthMonitor.healthCheck();

      expect(health.components.length).toBeGreaterThanOrEqual(2);
      expect(health.version).toBe('1.0.0');
      expect(health.timestamp).toBeGreaterThan(0);
      expect(health.uptime).toBeGreaterThanOrEqual(0);
    });

    it('should detect unhealthy components', async () => {
      const events: Array<{ type: string; component?: string }> = [];

      testContext.healthMonitor.on('component_unhealthy', (event) => {
        events.push({ type: event.type, component: event.component });
      });

      testContext.healthMonitor.registerComponent('failingComponent', {
        name: 'failingComponent',
        status: 'healthy',
        operational: true,
        errorCount: 0,
        lastCheck: Date.now(),
      });

      // Update to unhealthy
      testContext.healthMonitor.updateComponent('failingComponent', {
        status: 'unhealthy',
        operational: false,
        errorCount: 1,
        error: 'Connection failed',
      });

      expect(events.length).toBe(1);
      expect(events[0].type).toBe('component_unhealthy');
      expect(events[0].component).toBe('failingComponent');
    });

    it('should export metrics in Prometheus format', async () => {
      await testContext.healthMonitor.healthCheck();

      const prometheusMetrics = testContext.healthMonitor.exportPrometheusMetrics();

      expect(prometheusMetrics).toContain('aios_sdk_info');
      expect(prometheusMetrics).toContain('aios_sdk_uptime_ms');
      expect(prometheusMetrics).toContain('aios_sdk_health_status');
      expect(prometheusMetrics).toContain('aios_sdk_requests_total');
    });

    it('should achieve <10ms health check latency', async () => {
      const { latencyMs } = await performanceMeter.measure('healthCheck', async () => {
        return testContext.healthMonitor.healthCheck();
      });

      assertLatency(latencyMs, 10, 'healthCheck');
      expect(latencyMs).toBeLessThan(10);
    });
  });

  // ==========================================
  // All WP Integration
  // ==========================================

  describe('All WP: End-to-End Integration', () => {
    it('should complete full workflow with all components', async () => {
      // 1. Start Direct Channel (WP1)
      const server = await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      // 2. Set up health monitoring (WP5)
      testContext.healthMonitor.setDirectChannel(client);

      // 3. Acquire session (WP2)
      const { session, isNew } = await testContext.sessionManager.acquireSession();
      expect(isNew).toBe(true);

      // 4. Perform TML simulation via Direct Channel (WP1)
      const simulateResult = await client.simulate('<Box title="Test">Content</Box>');
      expect(simulateResult.valid).toBe(true);

      // 5. Cache the result (WP3)
      const cachedResult = await testContext.cache.get(
        session.id,
        'performance',
        async () => ({
          windowPressure: 0.3,
          reasoningDensity: 0.7,
        }),
        { ttl: SMART_TTL.PERFORMANCE }
      );
      expect(cachedResult).toBeDefined();

      // 6. Create and parse structured receipt (WP4)
      const receipt = mockFactory.createStructuredReceipt({
        sessionId: session.id,
        data: { simulation: simulateResult },
      });

      const parsedReceipt = testContext.sdk.parseReceipt(receipt);
      expect(parsedReceipt.success).toBe(true);
      expect(parsedReceipt.data).toBeDefined();

      // 7. Check health (WP5)
      const health = await testContext.healthMonitor.healthCheck();
      expect(health.status).toBe('healthy');

      // 8. Verify all components are tracked
      expect(health.components.length).toBeGreaterThan(0);

      // Cleanup
      testContext.sessionManager.releaseSession(session.id);
    });

    it('should handle session reuse with cache invalidation', async () => {
      // Acquire and release session multiple times
      const { session: session1 } = await testContext.sessionManager.acquireSession();

      // Cache some data
      await testContext.cache.getPerformance(session1.id, async () => ({
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      }));

      testContext.sessionManager.releaseSession(session1.id);

      // Re-acquire same session
      const { session: session2, isNew } = await testContext.sessionManager.acquireSession(session1.id);
      expect(isNew).toBe(false);
      expect(session2.id).toBe(session1.id);

      // Invalidate cache for this session
      const invalidatedCount = testContext.cache.invalidate(session1.id);
      expect(invalidatedCount).toBeGreaterThanOrEqual(0);

      testContext.sessionManager.releaseSession(session2.id);
    });

    it('should maintain performance with all components active', async () => {
      await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();
      testContext.healthMonitor.setDirectChannel(client);

      const iterations = 10;
      const latencies: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();

        // Full workflow
        const { session } = await testContext.sessionManager.acquireSession();
        await client.simulate('<Box>Test</Box>');
        await testContext.cache.getPerformance(session.id, async () => ({
          windowPressure: 0.5,
          reasoningDensity: 0.8,
        }));
        await testContext.healthMonitor.healthCheck();
        testContext.sessionManager.releaseSession(session.id);

        latencies.push(performance.now() - start);
      }

      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      expect(avgLatency).toBeLessThan(500); // Should complete full workflow in <500ms
    });
  });

  // ==========================================
  // WP Acceptance Criteria Verification
  // ==========================================

  describe('WP Acceptance Criteria Verification', () => {
    it('WP1: Direct Channel <100ms latency', async () => {
      await directEnv.startServer({ debug: false });
      const client = await directEnv.createClient();

      const latencies: number[] = [];

      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        await client.simulate('<Box>Test</Box>');
        latencies.push(performance.now() - start);
      }

      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      expect(avgLatency).toBeLessThan(100);
    });

    it('WP2: Session Manager >90% reuse rate', async () => {
      // Acquire and release same session multiple times
      const { session } = await testContext.sessionManager.acquireSession();
      testContext.sessionManager.releaseSession(session.id);

      for (let i = 0; i < 10; i++) {
        const { session: reusedSession, isNew } = await testContext.sessionManager.acquireSession(session.id);
        expect(isNew).toBe(false);
        expect(reusedSession.id).toBe(session.id);
        testContext.sessionManager.releaseSession(reusedSession.id);
      }

      const stats = testContext.sessionManager.getStats();
      expect(stats.reuseRate).toBeGreaterThanOrEqual(90);
      expect(testContext.sessionManager.isReuseRateTargetMet()).toBe(true);
    });

    it('WP2: Session acquisition <10ms', async () => {
      const latencies: number[] = [];

      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        const { session } = await testContext.sessionManager.acquireSession();
        latencies.push(performance.now() - start);
        testContext.sessionManager.releaseSession(session.id);
      }

      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      expect(avgLatency).toBeLessThan(10);
    });

    it('WP3: Cache hit rate >70%', async () => {
      const session = mockFactory.createSession();

      // First call - cache miss
      await testContext.cache.getPerformance(session.id, async () => ({
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      }));

      // Multiple calls - should be cache hits
      for (let i = 0; i < 10; i++) {
        await testContext.cache.getPerformance(session.id, async () => ({
          windowPressure: Math.random(),
          reasoningDensity: Math.random(),
        }));
      }

      const stats = testContext.cache.getStats();
      expect(stats.hitRate).toBeGreaterThanOrEqual(0.70);
    });

    it('WP3: Cache hit <1ms', async () => {
      const session = mockFactory.createSession();

      // Populate cache
      await testContext.cache.getPerformance(session.id, async () => ({
        windowPressure: 0.5,
        reasoningDensity: 0.8,
      }));

      // Measure cache hit latency
      const latencies: number[] = [];

      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        await testContext.cache.getPerformance(session.id, async () => ({
          windowPressure: 0.9,
          reasoningDensity: 0.9,
        }));
        latencies.push(performance.now() - start);
      }

      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      expect(avgLatency).toBeLessThan(1);
    });

    it('WP4: Structured Receipt parsing works', () => {
      const receipt = mockFactory.createStructuredReceipt({
        data: { test: true, value: 123 },
      });

      const result = testContext.sdk.parseReceipt(receipt);

      expect(result.success).toBe(true);
      expect(result.data).toEqual({ test: true, value: 123 });
      expect(result.isLegacyFormat).toBe(false);
    });

    it('WP5: Health check returns 10+ metrics', async () => {
      const health = await testContext.healthMonitor.healthCheck();

      // Count metrics
      const metricCount =
        health.components.length +
        Object.keys(health.performance).length +
        Object.keys(health.memory).length +
        Object.keys(health.sessions).length +
        Object.keys(health.messageQueue).length;

      expect(metricCount).toBeGreaterThanOrEqual(10);
    });

    it('WP5: Health check <10ms', async () => {
      const latencies: number[] = [];

      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        await testContext.healthMonitor.healthCheck();
        latencies.push(performance.now() - start);
      }

      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      expect(avgLatency).toBeLessThan(10);
    });
  });
});
