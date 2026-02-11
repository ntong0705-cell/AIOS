import { AIOSAgentSDK } from '../aios-agent-sdk';
import type { SendResult } from '../../types';
import { DirectChannelClient, DirectChannelClientConfig } from '../../channel/direct';
import { readHeartbeat } from '../../daemon-manager';
import type { DryRunReport } from '@/schemas/core';
import type { RenderResult } from '@/services/tml/pipeline';
import { ContextAudit, NeuralTrace, MetabolicROI, SimulationReport } from './types';
import { SessionPoolManager as SessionManager, SessionMetrics } from '../../session/manager';
import { DevToolsCache, SMART_TTL, CacheStats } from '../../cache';

/**
 * Configuration for AIOS DevTools Direct Channel.
 */
export interface DevToolsDirectConfig {
  /** Enable Direct Channel for fast operations */
  enabled?: boolean;
  /** WebSocket URL for Direct Channel (auto-detected if not provided) */
  url?: string;
  /** Enable debug logging */
  debug?: boolean;
  /** Request timeout in milliseconds */
  requestTimeoutMs?: number;
}

/**
 * AIOS DevTools SDK - The "Agent F12" Toolkit.
 * Provides programmatic access to AIOS internal debugging and performance metrics.
 *
 * Features:
 * - Direct Channel: WebSocket-based low-latency (<100ms) operations
 * - Traditional Channel: LLM-based operations (45s latency, full context)
 * - SessionManager: Unified session lifecycle management with pooling
 * - DevToolsCache: Smart caching with TTL strategy and LRU eviction
 */
export class AIOSDevTools {
  private directClient: DirectChannelClient | null = null;
  private directConfig: DevToolsDirectConfig;
  private sessionManager: SessionManager;
  private devToolsCache: DevToolsCache;

  constructor(
    private sdk: AIOSAgentSDK,
    directConfig?: DevToolsDirectConfig
  ) {
    this.directConfig = {
      enabled: directConfig?.enabled ?? true,
      url: directConfig?.url,
      debug: directConfig?.debug ?? false,
      requestTimeoutMs: directConfig?.requestTimeoutMs ?? 5000,
    };
    this.sessionManager = new SessionManager(sdk, { debug: directConfig?.debug });
    this.devToolsCache = new DevToolsCache(this.sessionManager, 1000);
  }

  /**
   * Initialize the Direct Channel client.
   * Call this before using simulateFast() or other direct methods.
   * @param url Optional WebSocket URL (auto-detected if not provided)
   */
  async initializeDirectChannel(url?: string): Promise<void> {
    if (!this.directConfig.enabled) {
      throw new Error('Direct Channel is disabled in configuration');
    }

    // Auto-detect URL if not provided
    const channelUrl = url || this.directConfig.url || this.detectDirectChannelUrl();

    if (!channelUrl) {
      throw new Error('Direct Channel URL not available. Ensure AIOS daemon is running with Direct Channel enabled.');
    }

    this.directClient = new DirectChannelClient({
      url: channelUrl,
      debug: this.directConfig.debug,
      requestTimeoutMs: this.directConfig.requestTimeoutMs,
      reconnectIntervalMs: 5000,
      maxReconnectAttempts: 3,
    });

    await this.directClient.connect();
  }

  /**
   * Dispose of resources, including Direct Channel connection, SessionManager, and DevToolsCache.
   */
  dispose(): void {
    if (this.directClient) {
      this.directClient.disconnect();
      this.directClient = null;
    }
    this.sessionManager.dispose();
    this.devToolsCache.invalidateAll();
  }

  /**
   * Get the SessionManager instance for advanced session operations.
   */
  getSessionManager(): SessionManager {
    return this.sessionManager;
  }

  /**
   * Get the DevToolsCache instance for cache operations.
   */
  getCache(): DevToolsCache {
    return this.devToolsCache;
  }

  /**
   * Get cache statistics including hit rate and memory usage.
   */
  getCacheStats(): CacheStats {
    return this.devToolsCache.getStats();
  }

  /**
   * Invalidate cache for a specific session.
   * Call this when session data is updated.
   */
  invalidateCache(sessionId: string): void {
    this.devToolsCache.invalidate(sessionId);
  }

  /**
   * Check if cache hit rate target (>70%) is being met.
   */
  isCacheHitRateTargetMet(): boolean {
    return this.devToolsCache.isHitRateTargetMet();
  }

  /**
   * Check if Direct Channel is available and connected.
   */
  isDirectChannelConnected(): boolean {
    return this.directClient?.isConnected() ?? false;
  }

  /**
   * Create an inspector for a specific session.
   * Uses SessionManager for efficient session pooling and DevToolsCache for caching.
   * @param sessionId The ID of the session to inspect
   */
  inspect(sessionId: string): SessionInspector {
    return new SessionInspector(this.sdk, sessionId, this.directClient, this.sessionManager, this.devToolsCache);
  }

  /**
   * Get all metrics for a session in a single batch query.
   * This is a convenience method that uses the SessionManager for efficient batch queries.
   *
   * @param sessionId The session ID to query
   * @param options Optional configuration for the batch query
   * @returns All session metrics in a single batch
   */
  async getAllMetrics(
    sessionId: string,
    options?: {
      useCache?: boolean;
      cacheTtlMs?: number;
      forceRefresh?: boolean;
    }
  ): Promise<SessionMetrics> {
    return this.sessionManager.getAllMetrics(sessionId, {
      getPerformance: async () => {
        const inspector = this.inspect(sessionId);
        return inspector.getPerformance();
      },
      getTraces: async () => {
        const inspector = this.inspect(sessionId);
        return inspector.getConsole();
      },
      getMetabolicROI: async () => {
        const inspector = this.inspect(sessionId);
        return inspector.getMetabolicROI();
      },
      getSessionInfo: async () => {
        if (this.directClient?.isConnected()) {
          const inspector = this.inspect(sessionId);
          const info = await inspector.getSessionInfoFast();
          return {
            id: info.id,
            turnCount: info.turnCount,
            mode: { type: 'BOOT' } as const, // Default mode since getSessionInfoFast returns context instead of mode
          };
        }
        // Fallback to basic info from SDK
        const session = await this.sdk.getSession(sessionId);
        return {
          id: sessionId,
          turnCount: session?.turnCount ?? 0,
          mode: session?.mode ?? { type: 'BOOT' },
        };
      },
    });
  }

  /**
   * Run a zero-cost simulation of TML rendering.
   * Uses the traditional LLM-based channel (45s latency).
   * @param tml The TML code to simulate
   * @returns A report containing potential clipping points and token costs
   * @deprecated Use simulateFast() for <100ms latency
   */
  async simulate(tml: string): Promise<SimulationReport> {
    const payload = {
        type: 'EXEC_SYS',
        payload: {
            command: '/sys/debug',
            args: ['dry_run', tml]
        }
    };

    const result = await this.sdk.send(JSON.stringify(payload), {
      waitForCompletion: true,
    });

    return this.parseResult<SimulationReport>(result);
  }

  /**
   * Fast TML simulation using Direct Channel.
   * Bypasses LLM completely, achieving <100ms latency.
   * Falls back to legacy simulate() if Direct Channel is unavailable.
   *
   * @param tml The TML code to simulate
   * @param options Optional width/height for simulation
   * @returns Dry-run report with clip points and metrics
   *
   * @example
   * ```typescript
   * const devtools = new AIOSDevTools(sdk);
   *
   * const report = await devtools.simulateFast('<Box>Hello</Box>');
   * console.log(report.valid); // true if no clipping
   * console.log(report.latencyMs); // ~10-50ms (direct) or ~45s (legacy fallback)
   * ```
   */
  async simulateFast(
    tml: string,
    options?: { width?: number; height?: number }
  ): Promise<DryRunReport & { latencyMs?: number }> {
    await this.tryAutoConnect();

    if (!this.directClient?.isConnected()) {
      // Graceful fallback to legacy LLM channel
      const startTime = Date.now();
      const report = await this.simulate(tml);
      // Convert SimulationReport to DryRunReport format
      return {
        valid: report.clipPoints.length === 0,
        clipPoints: report.clipPoints.map(p => ({
          location: `(${p.x},${p.y})`,
          type: 'TML_CLIP',
          message: 'Content exceeds terminal bounds',
          severity: 'ERROR' as const,
        })),
        metrics: {
          estimatedTokenCost: report.tokenCost,
          visualHeat: report.visualHeat,
          pixelDensity: report.pixelDensity,
          wouldBeWrites: report.snapshot.length,
        },
        summary: report.clipPoints.length === 0
          ? 'TML renders within bounds'
          : `TML would clip at ${report.clipPoints.length} points`,
        latencyMs: Date.now() - startTime,
      };
    }

    const startTime = Date.now();
    const result = await this.directClient.simulate(tml, options);
    const latencyMs = Date.now() - startTime;

    return {
      ...result,
      latencyMs,
    };
  }

  /**
   * Render TML to ANSI using Direct Channel.
   * Bypasses LLM for local rendering.
   *
   * @param tml The TML code to render
   * @param options Optional rendering options
   * @returns Render result with ANSI output and metrics
   * @throws Error if Direct Channel is unavailable (no legacy fallback for render)
   */
  async renderFast(
    tml: string,
    options?: { width?: number; height?: number; dryRun?: boolean }
  ): Promise<RenderResult & { latencyMs?: number }> {
    await this.tryAutoConnect();

    if (!this.directClient?.isConnected()) {
      throw new Error(
        'Direct Channel not available. Ensure the AIOS daemon is running with Direct Channel enabled.'
      );
    }

    const startTime = Date.now();
    const result = await this.directClient.render(tml, options);
    const latencyMs = Date.now() - startTime;

    return {
      ...result,
      latencyMs,
    };
  }

  /**
   * Execute VFS operation via Direct Channel.
   * Provides low-latency access to the virtual filesystem.
   *
   * @param path VFS path
   * @param operation Operation type ('read', 'write', 'exec')
   * @param data Optional data for write/exec operations
   * @returns Operation result
   */
  async vfsExec<T = unknown>(
    path: string,
    operation: 'read' | 'write' | 'exec',
    data?: unknown
  ): Promise<T> {
    await this.tryAutoConnect();

    if (!this.directClient?.isConnected()) {
      throw new Error(
        'Direct Channel not available. Ensure the AIOS daemon is running with Direct Channel enabled.'
      );
    }

    switch (operation) {
      case 'read':
        return this.directClient.vfsRead<T>(path);
      case 'write':
        return this.directClient.vfsWrite<T>(path, data);
      case 'exec':
        const { cmd, args } = (data as { cmd: string; args?: unknown[] }) || {};
        return this.directClient.vfsExec<T>(path, cmd, args);
      default:
        throw new Error(`Unsupported VFS operation: ${operation}`);
    }
  }

  /**
   * Get Direct Channel server statistics.
   * Returns performance metrics and connection info.
   */
  async getDirectChannelStats(): Promise<{
    connected: boolean;
    stats?: {
      totalRequests: number;
      failedRequests: number;
      averageLatencyMs: number;
      connectedClients: number;
      startedAt: number;
    };
  }> {
    if (!this.directClient || !this.directClient.isConnected()) {
      return { connected: false };
    }

    const metrics = await this.directClient.metricsAll();
    return {
      connected: true,
      stats: metrics.server,
    };
  }

  /**
   * Auto-detect Direct Channel URL from environment or daemon heartbeat.
   */
  private detectDirectChannelUrl(): string | null {
    // 1. Check environment variable
    if (process.env.AIOS_DIRECT_CHANNEL_URL) {
      return process.env.AIOS_DIRECT_CHANNEL_URL;
    }

    // 2. Discover from daemon heartbeat
    const busRoot = (this.sdk as unknown as { config: { busRoot: string } }).config.busRoot || 'aios_bus';
    const heartbeat = readHeartbeat(busRoot);
    if (heartbeat?.directChannelPort) {
      return `ws://localhost:${heartbeat.directChannelPort}`;
    }

    return null;
  }

  /**
   * Attempt to auto-connect to Direct Channel without throwing.
   * If already connected or disabled, returns immediately.
   * Any errors are silently swallowed (graceful degradation).
   */
  async tryAutoConnect(): Promise<void> {
    if (this.directClient?.isConnected() || !this.directConfig.enabled) {
      return;
    }

    try {
      const url = this.directConfig.url || this.detectDirectChannelUrl();
      if (!url) return;

      this.directClient = new DirectChannelClient({
        url,
        debug: this.directConfig.debug,
        requestTimeoutMs: this.directConfig.requestTimeoutMs,
        reconnectIntervalMs: 5000,
        maxReconnectAttempts: 3,
      });

      await this.directClient.connect();
    } catch {
      // Silently swallow — callers degrade gracefully
    }
  }

  private parseResult<T>(result: SendResult): T {
    if (!result.receipt?.success) {
      throw new Error(`DevTools query failed: ${result.receipt?.error || 'Unknown error'}`);
    }

    // The result is wrapped in a JSON block in the receipt content by our Enhanced Courier
    const content = result.receipt.content || '';
    const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);

    if (!jsonMatch) {
      throw new Error('Failed to parse JSON result from receipt content');
    }

    try {
      return JSON.parse(jsonMatch[1]) as T;
    } catch (e) {
      throw new Error(`Failed to parse DevTools JSON: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

/**
 * Inspector for a specific AIOS session.
 * Supports both traditional LLM-based and Direct Channel operations.
 * Uses DevToolsCache for smart caching with TTL strategy.
 */
export class SessionInspector {
  constructor(
    private sdk: AIOSAgentSDK,
    private sessionId: string,
    private directClient: DirectChannelClient | null = null,
    private sessionManager?: SessionManager,
    private devToolsCache?: DevToolsCache
  ) {}

  /**
   * Get cognitive load and performance metrics.
   * Uses cache with 5s TTL, Direct Channel if available, falls back to LLM channel.
   */
  async getPerformance(): Promise<ContextAudit> {
    // Use cache if available
    if (this.devToolsCache) {
      return this.devToolsCache.getPerformance(this.sessionId, async () => {
        return this.fetchPerformance();
      });
    }

    // Fallback to direct fetch
    return this.fetchPerformance();
  }

  /**
   * Fetch performance data without caching.
   */
  private async fetchPerformance(): Promise<ContextAudit> {
    if (this.directClient?.isConnected()) {
      return this.directClient.vfsRead<ContextAudit>('/sys/debug/context_audit');
    }

    const payload = {
        type: 'EXEC_SYS',
        payload: { command: '/sys/debug/context_audit' }
    };
    const result = await this.sdk.send(JSON.stringify(payload), {
      sessionId: this.sessionId,
      waitForCompletion: true
    });
    return this.parseResult<ContextAudit>(result);
  }

  /**
   * Get reasoning traces and causality events.
   * Uses cache with 1s TTL, Direct Channel if available, falls back to LLM channel.
   */
  async getConsole(): Promise<NeuralTrace[]> {
    // Use cache if available
    if (this.devToolsCache) {
      return this.devToolsCache.getTraces(this.sessionId, async () => {
        return this.fetchConsole();
      });
    }

    // Fallback to direct fetch
    return this.fetchConsole();
  }

  /**
   * Fetch console traces without caching.
   */
  private async fetchConsole(): Promise<NeuralTrace[]> {
    if (this.directClient?.isConnected()) {
      const data = await this.directClient.vfsRead<{ traces: NeuralTrace[] }>('/sys/debug/neural_trace');
      return data.traces;
    }

    const payload = {
        type: 'EXEC_SYS',
        payload: { command: '/sys/debug/neural_trace' }
    };
    const result = await this.sdk.send(JSON.stringify(payload), {
      sessionId: this.sessionId,
      waitForCompletion: true
    });
    const data = this.parseResult<{ traces: NeuralTrace[] }>(result);
    return data.traces;
  }

  /**
   * Get metabolic ROI and efficiency data.
   * Uses cache with 10s TTL, Direct Channel if available, falls back to LLM channel.
   */
  async getMetabolicROI(): Promise<MetabolicROI> {
    // Use cache if available
    if (this.devToolsCache) {
      return this.devToolsCache.getROI(this.sessionId, async () => {
        return this.fetchMetabolicROI();
      });
    }

    // Fallback to direct fetch
    return this.fetchMetabolicROI();
  }

  /**
   * Fetch metabolic ROI data without caching.
   */
  private async fetchMetabolicROI(): Promise<MetabolicROI> {
    if (this.directClient?.isConnected()) {
      return this.directClient.vfsRead<MetabolicROI>('/sys/debug/metabolic_roi');
    }

    const payload = {
        type: 'EXEC_SYS',
        payload: { command: '/sys/debug/metabolic_roi' }
    };
    const result = await this.sdk.send(JSON.stringify(payload), {
      sessionId: this.sessionId,
      waitForCompletion: true
    });
    return this.parseResult<MetabolicROI>(result);
  }

  /**
   * Get session info via Direct Channel (fast).
   * Only available when Direct Channel is connected.
   */
  async getSessionInfoFast(): Promise<{
    id: string;
    turnCount: number;
    context: Record<string, unknown>;
  }> {
    if (!this.directClient?.isConnected()) {
      throw new Error('Direct Channel not connected');
    }

    return this.directClient.vfsRead('/proc/session');
  }

  /**
   * Get all metrics for this session in a single batch query.
   * Combines performance, console traces, and metabolic ROI into one call.
   *
   * @param options Optional configuration for the batch query
   * @returns All session metrics in a single batch
   *
   * @example
   * ```typescript
   * const inspector = devtools.inspect('sess_abc123');
   * const metrics = await inspector.getAllMetrics();
   * console.log(metrics.performance.windowPressure);
   * console.log(metrics.console.length);
   * console.log(metrics.metabolicROI.roi);
   * ```
   */
  async getAllMetrics(
    options?: {
      useCache?: boolean;
      cacheTtlMs?: number;
      forceRefresh?: boolean;
    }
  ): Promise<SessionMetrics> {
    if (!this.sessionManager) {
      throw new Error('SessionManager not available. Ensure AIOSDevTools is properly initialized.');
    }

    return this.sessionManager.getAllMetrics(this.sessionId, {
      getPerformance: () => this.getPerformance(),
      getTraces: () => this.getConsole(),
      getMetabolicROI: () => this.getMetabolicROI(),
      getSessionInfo: async () => {
        if (this.directClient?.isConnected()) {
          const info = await this.getSessionInfoFast();
          return {
            id: info.id,
            turnCount: info.turnCount,
            mode: { type: 'BOOT' } as const, // Default mode since getSessionInfoFast returns context instead of mode
          };
        }
        // Fallback to basic info from SDK
        const session = await this.sdk.getSession(this.sessionId);
        return {
          id: this.sessionId,
          turnCount: session?.turnCount ?? 0,
          mode: session?.mode ?? { type: 'BOOT' },
        };
      },
    });
  }

  private parseResult<T>(result: SendResult): T {
    if (!result.receipt?.success) {
      throw new Error(`Session inspection failed: ${result.receipt?.error || 'Unknown error'}`);
    }

    const content = result.receipt.content || '';
    const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);

    if (!jsonMatch) {
      // If not in markdown block, try parsing the whole content
      try {
          return JSON.parse(content) as T;
      } catch {
          throw new Error('Failed to parse JSON result from session receipt');
      }
    }

    return JSON.parse(jsonMatch[1]) as T;
  }
}
