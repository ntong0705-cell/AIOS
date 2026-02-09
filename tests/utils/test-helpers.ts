/**
 * WP6: Test Utilities and Helpers
 *
 * Provides test helpers for:
 * - Direct Channel setup/teardown
 * - Mock session factory
 * - Performance measurement utilities
 * - Concurrent test utilities
 */

import { DirectChannelServer, DirectChannelClient } from '@/aios/agent-bridge/channel/direct';
import { SessionPoolManager as SessionManager } from '@/aios/agent-bridge/session/manager';
import { DevToolsCache } from '@/aios/agent-bridge/cache/devtools';
import { HealthMonitor } from '@/aios/agent-bridge/health/monitor';
import { AIOSAgentSDK } from '@/aios/agent-bridge/sdk/aios-agent-sdk';
import type { ISession, SystemMode, StructuredReceipt } from '@/aios/protocol/core';
import type { ContextAudit, NeuralTrace, MetabolicROI } from '@/aios/agent-bridge/sdk/devtools/types';
import * as fs from 'fs';
import * as path from 'path';

// ==========================================
// Types
// ==========================================

export interface TestContext {
  sdk: AIOSAgentSDK;
  sessionManager: SessionManager;
  cache: DevToolsCache;
  healthMonitor: HealthMonitor;
  directServer?: DirectChannelServer;
  directClient?: DirectChannelClient;
  testDir: string;
}

export interface PerformanceResult {
  operation: string;
  latencyMs: number;
  success: boolean;
  timestamp: number;
}

export interface ConcurrentTestResult {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageLatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  throughputRps: number;
  errors: Array<{ requestId: string; error: string }>;
}

// ==========================================
// Direct Channel Helpers
// ==========================================

/**
 * Test environment for Direct Channel
 */
export class DirectChannelTestEnvironment {
  private server: DirectChannelServer | null = null;
  private clients: DirectChannelClient[] = [];
  private testDir: string;

  constructor(testDir: string = 'test_aios_bus') {
    this.testDir = testDir;
  }

  /**
   * Start the Direct Channel server
   */
  async startServer(config: { port?: number; debug?: boolean } = {}): Promise<DirectChannelServer> {
    this.server = new DirectChannelServer({
      port: config.port ?? 0, // Random available port
      host: 'localhost',
      debug: config.debug ?? false,
    });

    await this.server.initialize();
    return this.server;
  }

  /**
   * Create a new client connected to the server
   */
  async createClient(serverUrl?: string): Promise<DirectChannelClient> {
    const url = serverUrl || this.server?.getUrl();
    if (!url) {
      throw new Error('Server not started or URL not provided');
    }

    const client = new DirectChannelClient({
      url,
      debug: false,
      reconnectIntervalMs: 100,
      maxReconnectAttempts: 3,
      requestTimeoutMs: 5000,
    });

    await client.connect();
    this.clients.push(client);
    return client;
  }

  /**
   * Get the server instance
   */
  getServer(): DirectChannelServer {
    if (!this.server) {
      throw new Error('Server not started');
    }
    return this.server;
  }

  /**
   * Clean up all resources
   */
  async dispose(): Promise<void> {
    // Disconnect all clients
    for (const client of this.clients) {
      client.disconnect();
    }
    this.clients = [];

    // Dispose server
    if (this.server) {
      await this.server.dispose();
      this.server = null;
    }

    // Clean up test directory
    if (fs.existsSync(this.testDir)) {
      fs.rmSync(this.testDir, { recursive: true, force: true });
    }
  }
}

// ==========================================
// Mock Session Factory
// ==========================================

/**
 * Factory for creating mock sessions
 */
export class MockSessionFactory {
  private counter = 0;

  /**
   * Create a mock session
   */
  createSession(overrides: Partial<ISession> = {}): ISession {
    this.counter++;
    const id = overrides.id || `test_sess_${Date.now()}_${this.counter}`;

    return {
      id,
      mode: overrides.mode || { type: 'BOOT' },
      metabolism: {
        energy: 100,
        heat: 0,
        load: 0,
        ...overrides.metabolism,
      },
      ui: {
        root: {
          type: 'box',
          props: { title: 'Test Session' },
          children: [],
        },
        lastUpdated: Date.now(),
        ...overrides.ui,
      },
      history: overrides.history || [],
      context: overrides.context || {},
      turnCount: overrides.turnCount || 0,
    };
  }

  /**
   * Create multiple mock sessions
   */
  createSessions(count: number, baseOverrides: Partial<ISession> = {}): ISession[] {
    return Array.from({ length: count }, (_, i) =>
      this.createSession({
        ...baseOverrides,
        id: `${baseOverrides.id || 'test_sess'}_${i}`,
      })
    );
  }

  /**
   * Create a mock ContextAudit
   */
  createContextAudit(overrides: Partial<ContextAudit> = {}): ContextAudit {
    return {
      windowPressure: 0.5,
      reasoningDensity: 1.0,
      ...overrides,
    };
  }

  /**
   * Create mock NeuralTraces
   */
  createNeuralTraces(count: number = 3): NeuralTrace[] {
    return Array.from({ length: count }, (_, i) => ({
      traceId: `trace_${i}`,
      type: 'test',
      causality: `Test causality ${i}`,
      impact: i % 2 === 0 ? 'low' : 'medium',
      timestamp: Date.now() - i * 1000,
    }));
  }

  /**
   * Create a mock MetabolicROI
   */
  createMetabolicROI(overrides: Partial<MetabolicROI> = {}): MetabolicROI {
    return {
      roi: 1.5,
      energy: 100,
      renderedPixels: 1000,
      ...overrides,
    };
  }

  /**
   * Create a mock StructuredReceipt
   */
  createStructuredReceipt(overrides: Partial<StructuredReceipt> = {}): StructuredReceipt {
    return {
      mailId: `mail_${Date.now()}_${this.counter++}`,
      sessionId: `sess_${Date.now()}`,
      success: true,
      data: { result: 'test' },
      timestamp: Date.now(),
      status: 'completed',
      ...overrides,
    };
  }

  /**
   * Reset the counter
   */
  reset(): void {
    this.counter = 0;
  }
}

// ==========================================
// Performance Measurement Utilities
// ==========================================

/**
 * Performance measurement utility
 */
export class PerformanceMeter {
  private results: PerformanceResult[] = [];

  /**
   * Measure the execution time of an operation
   */
  async measure<T>(
    operation: string,
    fn: () => Promise<T>
  ): Promise<{ result: T; latencyMs: number }> {
    const start = performance.now();
    try {
      const result = await fn();
      const latencyMs = performance.now() - start;
      this.results.push({
        operation,
        latencyMs,
        success: true,
        timestamp: Date.now(),
      });
      return { result, latencyMs };
    } catch (error) {
      const latencyMs = performance.now() - start;
      this.results.push({
        operation,
        latencyMs,
        success: false,
        timestamp: Date.now(),
      });
      throw error;
    }
  }

  /**
   * Measure synchronous operation
   */
  measureSync<T>(operation: string, fn: () => T): { result: T; latencyMs: number } {
    const start = performance.now();
    try {
      const result = fn();
      const latencyMs = performance.now() - start;
      this.results.push({
        operation,
        latencyMs,
        success: true,
        timestamp: Date.now(),
      });
      return { result, latencyMs };
    } catch (error) {
      const latencyMs = performance.now() - start;
      this.results.push({
        operation,
        latencyMs,
        success: false,
        timestamp: Date.now(),
      });
      throw error;
    }
  }

  /**
   * Get all results
   */
  getResults(): PerformanceResult[] {
    return [...this.results];
  }

  /**
   * Get results for a specific operation
   */
  getResultsFor(operation: string): PerformanceResult[] {
    return this.results.filter((r) => r.operation === operation);
  }

  /**
   * Calculate statistics for an operation
   */
  getStats(operation: string): {
    count: number;
    averageMs: number;
    minMs: number;
    maxMs: number;
    successRate: number;
  } {
    const results = this.getResultsFor(operation);
    if (results.length === 0) {
      return { count: 0, averageMs: 0, minMs: 0, maxMs: 0, successRate: 0 };
    }

    const latencies = results.map((r) => r.latencyMs);
    const successful = results.filter((r) => r.success).length;

    return {
      count: results.length,
      averageMs: latencies.reduce((a, b) => a + b, 0) / latencies.length,
      minMs: Math.min(...latencies),
      maxMs: Math.max(...latencies),
      successRate: successful / results.length,
    };
  }

  /**
   * Reset all results
   */
  reset(): void {
    this.results = [];
  }

  /**
   * Assert performance requirement
   */
  assertPerformance(
    operation: string,
    requirement: { maxLatencyMs: number; minSuccessRate?: number }
  ): void {
    const stats = this.getStats(operation);

    if (stats.count === 0) {
      throw new Error(`No results for operation: ${operation}`);
    }

    if (stats.averageMs > requirement.maxLatencyMs) {
      throw new Error(
        `Performance requirement failed for ${operation}: ` +
          `average latency ${stats.averageMs.toFixed(2)}ms exceeds ` +
          `maximum ${requirement.maxLatencyMs}ms`
      );
    }

    const minSuccessRate = requirement.minSuccessRate ?? 1.0;
    if (stats.successRate < minSuccessRate) {
      throw new Error(
        `Performance requirement failed for ${operation}: ` +
          `success rate ${(stats.successRate * 100).toFixed(1)}% below ` +
          `minimum ${(minSuccessRate * 100).toFixed(1)}%`
      );
    }
  }
}

// ==========================================
// Concurrent Test Utilities
// ==========================================

/**
 * Run concurrent requests and collect metrics
 */
export async function runConcurrentTest<T>({
  operation,
  concurrency,
  requestsPerWorker,
  warmupRequests = 0,
}: {
  operation: (requestId: string) => Promise<T>;
  concurrency: number;
  requestsPerWorker: number;
  warmupRequests?: number;
}): Promise<ConcurrentTestResult> {
  const errors: Array<{ requestId: string; error: string }> = [];
  const latencies: number[] = [];
  let successfulRequests = 0;
  let failedRequests = 0;

  // Warmup phase
  if (warmupRequests > 0) {
    const warmupPromises = Array.from({ length: warmupRequests }, (_, i) =>
      operation(`warmup_${i}`).catch(() => {
        // Ignore warmup errors
      })
    );
    await Promise.all(warmupPromises);
  }

  const startTime = performance.now();

  // Create workers
  const workers = Array.from({ length: concurrency }, async (_, workerId) => {
    for (let i = 0; i < requestsPerWorker; i++) {
      const requestId = `worker${workerId}_req${i}`;
      const reqStart = performance.now();

      try {
        await operation(requestId);
        const latency = performance.now() - reqStart;
        latencies.push(latency);
        successfulRequests++;
      } catch (error) {
        const latency = performance.now() - reqStart;
        latencies.push(latency);
        failedRequests++;
        errors.push({
          requestId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  });

  await Promise.all(workers);

  const totalTime = performance.now() - startTime;
  const totalRequests = successfulRequests + failedRequests;

  // Calculate percentiles
  const sortedLatencies = [...latencies].sort((a, b) => a - b);
  const p95Index = Math.floor(sortedLatencies.length * 0.95);
  const p99Index = Math.floor(sortedLatencies.length * 0.99);

  return {
    totalRequests,
    successfulRequests,
    failedRequests,
    averageLatencyMs: latencies.reduce((a, b) => a + b, 0) / latencies.length,
    minLatencyMs: sortedLatencies[0] || 0,
    maxLatencyMs: sortedLatencies[sortedLatencies.length - 1] || 0,
    p95LatencyMs: sortedLatencies[p95Index] || sortedLatencies[sortedLatencies.length - 1] || 0,
    p99LatencyMs: sortedLatencies[p99Index] || sortedLatencies[sortedLatencies.length - 1] || 0,
    throughputRps: totalRequests / (totalTime / 1000),
    errors,
  };
}

// ==========================================
// Test Setup Helpers
// ==========================================

/**
 * Create a test directory structure
 */
export function createTestDirectory(baseDir: string): void {
  const dirs = [
    baseDir,
    path.join(baseDir, 'inbox'),
    path.join(baseDir, 'processing'),
    path.join(baseDir, 'outbox'),
    path.join(baseDir, 'sessions'),
    path.join(baseDir, 'logs'),
    path.join(baseDir, 'callbacks'),
  ];

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Clean up test directory
 */
export function cleanupTestDirectory(baseDir: string): void {
  if (fs.existsSync(baseDir)) {
    fs.rmSync(baseDir, { recursive: true, force: true });
  }
}

/**
 * Wait for a condition to be true
 */
export async function waitFor(
  condition: () => boolean,
  timeoutMs: number = 5000,
  intervalMs: number = 100
): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Timeout waiting for condition after ${timeoutMs}ms`);
}

/**
 * Create a full test context with all components
 */
export async function createTestContext(
  testDir: string = `test_aios_bus_${Date.now()}`
): Promise<TestContext> {
  createTestDirectory(testDir);

  const sdk = new AIOSAgentSDK({
    busRoot: testDir,
    debug: false,
  });

  const sessionManager = new SessionManager(sdk, {
    maxPoolSize: 10,
    sessionTtlMs: 60000,
    cleanupIntervalMs: 5000,
    debug: false,
  });

  const cache = new DevToolsCache(sessionManager, 100);

  const healthMonitor = new HealthMonitor({
    autoCheck: false,
    debug: false,
  });

  return {
    sdk,
    sessionManager,
    cache,
    healthMonitor,
    testDir,
  };
}

/**
 * Dispose of a test context
 */
export async function disposeTestContext(context: TestContext): Promise<void> {
  context.sessionManager.dispose();
  context.cache.invalidateAll();
  context.healthMonitor.dispose();
  context.sdk.dispose();
  cleanupTestDirectory(context.testDir);
}

// ==========================================
// Assertion Helpers
// ==========================================

/**
 * Assert that latency is within threshold
 */
export function assertLatency(
  actualMs: number,
  maxMs: number,
  operation: string
): void {
  if (actualMs > maxMs) {
    throw new Error(
      `Latency assertion failed for ${operation}: ${actualMs.toFixed(2)}ms > ${maxMs}ms`
    );
  }
}

/**
 * Assert that a value is within range
 */
export function assertRange(
  actual: number,
  min: number,
  max: number,
  name: string
): void {
  if (actual < min || actual > max) {
    throw new Error(
      `Range assertion failed for ${name}: ${actual} not in [${min}, ${max}]`
    );
  }
}

/**
 * Assert that success rate meets requirement
 */
export function assertSuccessRate(
  successful: number,
  total: number,
  minRate: number
): void {
  const rate = successful / total;
  if (rate < minRate) {
    throw new Error(
      `Success rate assertion failed: ${(rate * 100).toFixed(1)}% < ${(minRate * 100).toFixed(1)}% ` +
        `(${successful}/${total})`
    );
  }
}

// Export singleton factory instance
export const mockFactory = new MockSessionFactory();
