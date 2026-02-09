/**
 * AIOS Agent Bridge Session Manager
 *
 * Unified session lifecycle management with:
 * - Session pooling for reuse (>90% reuse rate)
 * - Batch query API for efficient metrics retrieval
 * - Local caching with TTL
 * - Memory leak prevention through proper cleanup
 */

import type { ISession, SystemMode } from '../../protocol/core';
import type { SendResult } from '../types';
import type { AIOSAgentSDK } from '../sdk/aios-agent-sdk';
import type { ContextAudit, NeuralTrace, MetabolicROI } from '../sdk/devtools/types';

// Re-export types for convenience
export type { ContextAudit, NeuralTrace, MetabolicROI };

// ==========================================
// Types & Interfaces
// ==========================================

/**
 * Configuration options for SessionManager
 */
export interface SessionManagerConfig {
  /** Maximum number of sessions to keep in the pool */
  maxPoolSize?: number;
  /** Session TTL in milliseconds (default: 30 minutes) */
  sessionTtlMs?: number;
  /** Cleanup interval in milliseconds (default: 60 seconds) */
  cleanupIntervalMs?: number;
  /** Enable debug logging */
  debug?: boolean;
}

/**
 * Extended ContextAudit with error field for failed queries
 */
interface ContextAuditWithError extends ContextAudit {
  error?: string;
}

/**
 * Extended MetabolicROI with error field for failed queries
 */
interface MetabolicROIWithError extends MetabolicROI {
  telemetry?: {
    error?: string;
  };
}

/**
 * Pooled session entry with metadata
 */
interface PooledSession {
  session: ISession;
  acquiredAt: number;
  lastUsedAt: number;
  useCount: number;
  isAcquired: boolean;
}

/**
 * Session metrics cache entry
 */
interface MetricsCacheEntry {
  performance?: ContextAudit;
  console?: NeuralTrace[];
  metabolicROI?: MetabolicROI;
  timestamp: number;
  ttlMs: number;
}

/**
 * Complete session metrics for batch queries
 */
export interface SessionMetrics {
  sessionId: string;
  performance: ContextAudit;
  console: NeuralTrace[];
  metabolicROI: MetabolicROI;
  cached: boolean;
  timestamp: number;
}

/**
 * Session pool statistics
 */
export interface PoolStats {
  totalSessions: number;
  activeSessions: number;
  idleSessions: number;
  reuseRate: number;
  averageUseCount: number;
  cacheHitRate: number;
}

// ==========================================
// Session Manager Implementation
// ==========================================

/**
 * Manages AIOS sessions with pooling, caching, and batch query support.
 *
 * Features:
 * - Session pooling for >90% reuse rate
 * - Batch query API for all metrics in 1 round trip
 * - Local caching of session state
 * - Automatic cleanup to prevent memory leaks
 */
export class SessionPoolManager {
  private sdk: AIOSAgentSDK;
  private config: Required<SessionManagerConfig>;
  private pool: Map<string, PooledSession> = new Map();
  private metricsCache: Map<string, MetricsCacheEntry> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;
  private totalRequests = 0;
  private cacheHits = 0;
  private sessionCreations = 0;
  private sessionReuses = 0;

  constructor(sdk: AIOSAgentSDK, config: SessionManagerConfig = {}) {
    this.sdk = sdk;
    this.config = {
      maxPoolSize: config.maxPoolSize ?? 50,
      sessionTtlMs: config.sessionTtlMs ?? 30 * 60 * 1000, // 30 minutes
      cleanupIntervalMs: config.cleanupIntervalMs ?? 60000, // 1 minute
      debug: config.debug ?? false,
    };

    this.startCleanupInterval();
  }

  // ==========================================
  // Core Session Management
  // ==========================================

  /**
   * Acquire a session from the pool or create a new one.
   * Implements intelligent session reuse for >90% reuse rate.
   */
  async acquireSession(sessionId?: string): Promise<{ session: ISession; isNew: boolean }> {
    this.totalRequests++;

    // If specific session ID requested, try to get it
    if (sessionId) {
      const pooled = this.pool.get(sessionId);
      if (pooled && !pooled.isAcquired) {
        pooled.isAcquired = true;
        pooled.acquiredAt = Date.now();
        pooled.useCount++;
        pooled.lastUsedAt = Date.now();
        this.sessionReuses++;
        this.log(`Reusing session ${sessionId} (use #${pooled.useCount})`);
        return { session: pooled.session, isNew: false };
      }

      // Try to load from disk if not in pool
      const session = await this.sdk.getSession(sessionId);
      if (session) {
        this.addToPool(session, true);
        this.sessionReuses++;
        return { session, isNew: false };
      }
    }

    // Try to find an available idle session
    const idleSession = this.findIdleSession();
    if (idleSession) {
      idleSession.isAcquired = true;
      idleSession.acquiredAt = Date.now();
      idleSession.useCount++;
      idleSession.lastUsedAt = Date.now();
      this.sessionReuses++;
      this.log(`Reusing idle session ${idleSession.session.id} (use #${idleSession.useCount})`);
      return { session: idleSession.session, isNew: false };
    }

    // Create new session if pool not full
    if (this.pool.size < this.config.maxPoolSize) {
      const newSessionId = this.generateSessionId();
      const session: ISession = {
        id: newSessionId,
        mode: { type: 'BOOT' },
        metabolism: { energy: 100, heat: 0, load: 0 },
        ui: {
          root: { type: 'box', props: { title: 'Agent Session' }, children: [] },
          lastUpdated: Date.now(),
        },
        history: [],
        context: {},
        turnCount: 0,
      };

      this.addToPool(session, true);
      this.sessionCreations++;
      this.log(`Created new session ${newSessionId}`);
      return { session, isNew: true };
    }

    // Pool full - evict oldest idle session
    const evicted = this.evictOldestIdle();
    if (evicted) {
      this.log(`Evicted session ${evicted.session.id}, creating new`);
    }

    // Create new session after eviction
    const newSessionId = this.generateSessionId();
    const session: ISession = {
      id: newSessionId,
      mode: { type: 'BOOT' },
      metabolism: { energy: 100, heat: 0, load: 0 },
      ui: {
        root: { type: 'box', props: { title: 'Agent Session' }, children: [] },
        lastUpdated: Date.now(),
      },
      history: [],
      context: {},
      turnCount: 0,
    };

    this.addToPool(session, true);
    this.sessionCreations++;
    return { session, isNew: true };
  }

  /**
   * Release a session back to the pool.
   */
  releaseSession(sessionId: string): void {
    const pooled = this.pool.get(sessionId);
    if (pooled) {
      pooled.isAcquired = false;
      pooled.lastUsedAt = Date.now();
      this.log(`Released session ${sessionId}`);
    }
  }

  /**
   * Get a session by ID (from pool or disk).
   */
  async getSession(sessionId: string): Promise<ISession | undefined> {
    // Check pool first
    const pooled = this.pool.get(sessionId);
    if (pooled) {
      pooled.lastUsedAt = Date.now();
      return pooled.session;
    }

    // Fall back to disk
    return await this.sdk.getSession(sessionId);
  }

  /**
   * Update session state in the pool.
   */
  updateSession(session: ISession): void {
    const pooled = this.pool.get(session.id);
    if (pooled) {
      pooled.session = session;
      pooled.lastUsedAt = Date.now();
    } else {
      this.addToPool(session, false);
    }
  }

  /**
   * Remove a session from the pool and optionally delete from disk.
   */
  async destroySession(sessionId: string, deleteFromDisk = false): Promise<void> {
    this.pool.delete(sessionId);
    this.metricsCache.delete(sessionId);
    this.log(`Destroyed session ${sessionId}`);

    if (deleteFromDisk) {
      // Note: SDK doesn't have deleteSession yet, but we can clear from memory
      this.log(`Session ${sessionId} removed from memory (disk cleanup pending)`);
    }
  }

  // ==========================================
  // Batch Query API
  // ==========================================

  /**
   * Get all metrics for a session in a single round trip.
   * Uses caching to minimize API calls.
   *
   * @param sessionId - The session ID to query
   * @param fetchers - Optional fetcher functions for each metric type
   * @returns All session metrics in a single batch
   */
  async getAllMetrics(
    sessionId: string,
    fetchers?: {
      getPerformance?: () => Promise<ContextAudit>;
      getTraces?: () => Promise<NeuralTrace[]>;
      getMetabolicROI?: () => Promise<MetabolicROI>;
      getSessionInfo?: () => Promise<Pick<ISession, 'id' | 'turnCount' | 'mode'>>;
    }
  ): Promise<SessionMetrics> {
    // Check cache first
    const cached = this.getCachedMetrics(sessionId, 5000);
    if (cached) {
      this.cacheHits++;
      this.log(`Cache hit for session ${sessionId}`);
      return {
        sessionId,
        ...cached,
        cached: true,
        timestamp: Date.now(),
      };
    }

    // Batch query - get all metrics in parallel
    this.log(`Batch querying metrics for session ${sessionId}`);
    const startTime = Date.now();

    try {
      // Use provided fetchers or fall back to internal queries
      const [performance, console, metabolicROI] = await Promise.all([
        fetchers?.getPerformance ? fetchers.getPerformance() : this.queryPerformance(sessionId),
        fetchers?.getTraces ? fetchers.getTraces() : this.queryConsole(sessionId),
        fetchers?.getMetabolicROI ? fetchers.getMetabolicROI() : this.queryMetabolicROI(sessionId),
      ]);

      const metrics: SessionMetrics = {
        sessionId,
        performance,
        console,
        metabolicROI,
        cached: false,
        timestamp: Date.now(),
      };

      // Cache the results
      this.cacheMetrics(sessionId, { performance, console, metabolicROI }, 5000);

      this.log(`Batch query completed in ${Date.now() - startTime}ms`);
      return metrics;
    } catch (error) {
      throw new Error(`Failed to get all metrics for session ${sessionId}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get individual metrics (used by batch query and for partial updates).
   */
  async getPerformance(sessionId: string): Promise<ContextAudit> {
    const cached = this.metricsCache.get(sessionId);
    if (cached?.performance && Date.now() - cached.timestamp < cached.ttlMs) {
      this.cacheHits++;
      return cached.performance;
    }

    const result = await this.queryPerformance(sessionId);
    this.updateMetricsCache(sessionId, { performance: result });
    return result;
  }

  async getConsole(sessionId: string): Promise<NeuralTrace[]> {
    const cached = this.metricsCache.get(sessionId);
    if (cached?.console && Date.now() - cached.timestamp < cached.ttlMs) {
      this.cacheHits++;
      return cached.console;
    }

    const result = await this.queryConsole(sessionId);
    this.updateMetricsCache(sessionId, { console: result });
    return result;
  }

  async getMetabolicROI(sessionId: string): Promise<MetabolicROI> {
    const cached = this.metricsCache.get(sessionId);
    if (cached?.metabolicROI && Date.now() - cached.timestamp < cached.ttlMs) {
      this.cacheHits++;
      return cached.metabolicROI;
    }

    const result = await this.queryMetabolicROI(sessionId);
    this.updateMetricsCache(sessionId, { metabolicROI: result });
    return result;
  }

  // ==========================================
  // Pool Statistics
  // ==========================================

  /**
   * Get current pool statistics including reuse rate.
   */
  getStats(): PoolStats {
    let activeCount = 0;
    let idleCount = 0;
    let totalUseCount = 0;

    for (const pooled of this.pool.values()) {
      if (pooled.isAcquired) {
        activeCount++;
      } else {
        idleCount++;
      }
      totalUseCount += pooled.useCount;
    }

    const reuseRate = this.totalRequests > 0
      ? (this.sessionReuses / this.totalRequests) * 100
      : 0;

    const cacheHitRate = (this.cacheHits + this.totalRequests) > 0
      ? (this.cacheHits / (this.cacheHits + this.totalRequests)) * 100
      : 0;

    return {
      totalSessions: this.pool.size,
      activeSessions: activeCount,
      idleSessions: idleCount,
      reuseRate: Math.round(reuseRate * 100) / 100,
      averageUseCount: this.pool.size > 0 ? totalUseCount / this.pool.size : 0,
      cacheHitRate: Math.round(cacheHitRate * 100) / 100,
    };
  }

  /**
   * Check if the pool is meeting the >90% reuse rate target.
   */
  isReuseRateTargetMet(): boolean {
    return this.getStats().reuseRate >= 90;
  }

  // ==========================================
  // Cleanup & Resource Management
  // ==========================================

  /**
   * Clean up all resources and stop background tasks.
   * Call this when the manager is no longer needed to prevent memory leaks.
   */
  dispose(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }

    // Release all acquired sessions
    for (const pooled of this.pool.values()) {
      pooled.isAcquired = false;
    }

    // Clear caches
    this.pool.clear();
    this.metricsCache.clear();

    this.log('SessionManager disposed');
  }

  /**
   * Clean up expired sessions and stale cache entries.
   * Returns count of items cleaned up.
   */
  cleanup(): { sessionsRemoved: number; cacheEntriesRemoved: number } {
    const now = Date.now();
    let sessionsRemoved = 0;
    let cacheEntriesRemoved = 0;

    // Clean up expired sessions
    for (const [id, pooled] of this.pool.entries()) {
      if (!pooled.isAcquired && now - pooled.lastUsedAt > this.config.sessionTtlMs) {
        this.pool.delete(id);
        sessionsRemoved++;
      }
    }

    // Clean up stale cache entries
    for (const [id, entry] of this.metricsCache.entries()) {
      if (now - entry.timestamp > entry.ttlMs * 2) {
        this.metricsCache.delete(id);
        cacheEntriesRemoved++;
      }
    }

    if (sessionsRemoved > 0 || cacheEntriesRemoved > 0) {
      this.log(`Cleanup: removed ${sessionsRemoved} sessions, ${cacheEntriesRemoved} cache entries`);
    }

    return { sessionsRemoved, cacheEntriesRemoved };
  }

  // ==========================================
  // Private Helpers
  // ==========================================

  private addToPool(session: ISession, isAcquired: boolean): void {
    const now = Date.now();
    this.pool.set(session.id, {
      session,
      acquiredAt: now,
      lastUsedAt: now,
      useCount: isAcquired ? 1 : 0,
      isAcquired,
    });
  }

  private findIdleSession(): PooledSession | undefined {
    let oldest: PooledSession | undefined;

    for (const pooled of this.pool.values()) {
      if (!pooled.isAcquired) {
        if (!oldest || pooled.lastUsedAt < oldest.lastUsedAt) {
          oldest = pooled;
        }
      }
    }

    return oldest;
  }

  private evictOldestIdle(): PooledSession | undefined {
    const oldest = this.findIdleSession();
    if (oldest) {
      this.pool.delete(oldest.session.id);
      this.metricsCache.delete(oldest.session.id);
    }
    return oldest;
  }

  private getCachedMetrics(sessionId: string, ttlMs: number): Omit<SessionMetrics, 'sessionId' | 'cached' | 'timestamp'> | undefined {
    const cached = this.metricsCache.get(sessionId);
    if (!cached) return undefined;

    const isValid = Date.now() - cached.timestamp < ttlMs &&
                    cached.performance !== undefined &&
                    cached.console !== undefined &&
                    cached.metabolicROI !== undefined;

    if (isValid) {
      return {
        performance: cached.performance!,
        console: cached.console!,
        metabolicROI: cached.metabolicROI!,
      };
    }

    return undefined;
  }

  private cacheMetrics(
    sessionId: string,
    metrics: Partial<MetricsCacheEntry>,
    ttlMs: number
  ): void {
    const existing = this.metricsCache.get(sessionId);
    this.metricsCache.set(sessionId, {
      ...existing,
      ...metrics,
      timestamp: Date.now(),
      ttlMs,
    });
  }

  private updateMetricsCache(sessionId: string, partial: Partial<MetricsCacheEntry>): void {
    const existing = this.metricsCache.get(sessionId);
    this.metricsCache.set(sessionId, {
      ...existing,
      ...partial,
      timestamp: Date.now(),
      ttlMs: existing?.ttlMs ?? 5000,
    });
  }

  private async queryPerformance(sessionId: string): Promise<ContextAuditWithError> {
    const payload = {
      type: 'EXEC_SYS',
      payload: { command: '/sys/debug/context_audit' },
    };

    const result = await this.sdk.send(JSON.stringify(payload), {
      sessionId,
      waitForCompletion: true,
    });

    return this.parseResult<ContextAuditWithError>(result);
  }

  private async queryConsole(sessionId: string): Promise<NeuralTrace[]> {
    const payload = {
      type: 'EXEC_SYS',
      payload: { command: '/sys/debug/neural_trace' },
    };

    const result = await this.sdk.send(JSON.stringify(payload), {
      sessionId,
      waitForCompletion: true,
    });

    const data = this.parseResult<{ traces: NeuralTrace[] }>(result);
    return data.traces;
  }

  private async queryMetabolicROI(sessionId: string): Promise<MetabolicROIWithError> {
    const payload = {
      type: 'EXEC_SYS',
      payload: { command: '/sys/debug/metabolic_roi' },
    };

    const result = await this.sdk.send(JSON.stringify(payload), {
      sessionId,
      waitForCompletion: true,
    });

    return this.parseResult<MetabolicROIWithError>(result);
  }

  private parseResult<T>(result: SendResult): T {
    if (!result.receipt?.success) {
      throw new Error(`Query failed: ${result.receipt?.error || 'Unknown error'}`);
    }

    const content = result.receipt.content || '';
    const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);

    if (jsonMatch) {
      return JSON.parse(jsonMatch[1]) as T;
    }

    // Try parsing whole content if not in markdown block
    try {
      return JSON.parse(content) as T;
    } catch {
      throw new Error('Failed to parse JSON result from receipt');
    }
  }

  private generateSessionId(): string {
    return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, this.config.cleanupIntervalMs);
  }

  private log(...args: unknown[]): void {
    if (this.config.debug) {
      console.log('[SessionManager]', ...args);
    }
  }
}

export default SessionPoolManager;
