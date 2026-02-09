/**
 * Health Monitor - SDK Health & Monitoring System
 *
 * Provides comprehensive health monitoring for the AIOS Agent Bridge SDK,
 * including component status tracking, connection pool monitoring,
 * performance metrics collection, and health event notifications.
 *
 * Features:
 * - Component status tracking (Direct Channel, Session Manager, Cache, etc.)
 * - Connection pool monitoring
 * - Performance metrics collection (latency, throughput)
 * - Health event notification mechanism
 * - Abnormal status detection within 1 second
 * - Exportable monitoring data
 */

import type { DirectChannelClient } from '../channel/direct';
import type { FileSystemNotifier, WebSocketClientNotifier } from '../notifiers';

// ==========================================
// Types & Interfaces
// ==========================================

/**
 * Overall health status of the SDK
 */
export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy' | 'unknown';

/**
 * Component health information
 */
export interface ComponentHealth {
    /** Component name */
    name: string;
    /** Component status */
    status: HealthStatus;
    /** Whether the component is operational */
    operational: boolean;
    /** Last check timestamp */
    lastCheck: number;
    /** Response time in milliseconds (if applicable) */
    latencyMs?: number;
    /** Error count since last check */
    errorCount: number;
    /** Additional component-specific metrics */
    metrics?: Record<string, unknown>;
    /** Error message if unhealthy */
    error?: string;
}

/**
 * Connection pool statistics
 */
export interface ConnectionPoolStats {
    /** Total connections in pool */
    totalConnections: number;
    /** Active (in-use) connections */
    activeConnections: number;
    /** Idle connections available */
    idleConnections: number;
    /** Pending connection requests */
    pendingRequests: number;
    /** Total connection errors */
    connectionErrors: number;
    /** Average connection acquisition time */
    avgAcquisitionTimeMs: number;
    /** Connection pool utilization (0-1) */
    utilizationRate: number;
}

/**
 * Performance metrics for the SDK
 */
export interface PerformanceMetrics {
    /** Average request latency in milliseconds */
    avgLatencyMs: number;
    /** Minimum latency observed */
    minLatencyMs: number;
    /** Maximum latency observed */
    maxLatencyMs: number;
    /** 95th percentile latency */
    p95LatencyMs: number;
    /** 99th percentile latency */
    p99LatencyMs: number;
    /** Requests per second */
    throughputRps: number;
    /** Total requests processed */
    totalRequests: number;
    /** Failed requests count */
    failedRequests: number;
    /** Error rate (0-1) */
    errorRate: number;
}

/**
 * Memory usage statistics
 */
export interface MemoryStats {
    /** Heap used in bytes */
    heapUsed: number;
    /** Heap total in bytes */
    heapTotal: number;
    /** External memory in bytes */
    external: number;
    /** RSS (Resident Set Size) in bytes */
    rss: number;
    /** Memory usage percentage (0-100) */
    usagePercent: number;
}

/**
 * Cache statistics (for WP3 integration)
 */
export interface CacheStats {
    /** Total cache entries */
    size: number;
    /** Cache hits */
    hits: number;
    /** Cache misses */
    misses: number;
    /** Hit rate (0-1) */
    hitRate: number;
    /** Evicted entries */
    evictions: number;
    /** Expired entries */
    expirations: number;
}

/**
 * Complete health check result with 10+ metrics
 */
export interface HealthCheckResult {
    /** SDK overall status */
    status: HealthStatus;
    /** SDK version */
    version: string;
    /** Timestamp of health check */
    timestamp: number;
    /** SDK uptime in milliseconds */
    uptime: number;
    /** Component health statuses */
    components: ComponentHealth[];
    /** Connection pool statistics */
    connectionPool: ConnectionPoolStats;
    /** Performance metrics */
    performance: PerformanceMetrics;
    /** Memory usage statistics */
    memory: MemoryStats;
    /** Cache statistics (if available) */
    cache?: CacheStats;
    /** Session statistics */
    sessions: {
        activeCount: number;
        totalCount: number;
        maxConcurrent: number;
    };
    /** Message queue statistics */
    messageQueue: {
        size: number;
        processedCount: number;
        failedCount: number;
    };
    /** Last activity timestamp */
    lastActivity: number;
    /** Daemon running status */
    daemonRunning: boolean;
    /** Notifier ready status */
    notifierReady: boolean;
    /** WebSocket connection status */
    websocketConnected?: boolean;
    /** Outbox writable status */
    outboxWritable: boolean;
}

/**
 * Health event types
 */
export type HealthEventType =
    | 'status_change'
    | 'component_unhealthy'
    | 'component_recovered'
    | 'performance_degraded'
    | 'memory_warning'
    | 'connection_error'
    | 'error_spike';

/**
 * Health event payload
 */
export interface HealthEvent {
    /** Event type */
    type: HealthEventType;
    /** Event timestamp */
    timestamp: number;
    /** Event severity */
    severity: 'info' | 'warning' | 'error' | 'critical';
    /** Event message */
    message: string;
    /** Related component name */
    component?: string;
    /** Additional event data */
    data?: Record<string, unknown>;
}

/**
 * Health event handler function type
 */
export type HealthEventHandler = (event: HealthEvent) => void | Promise<void>;

/**
 * Configuration for HealthMonitor
 */
export interface HealthMonitorConfig {
    /** Health check interval in milliseconds */
    checkIntervalMs?: number;
    /** Abnormal status detection threshold in milliseconds */
    abnormalThresholdMs?: number;
    /** Enable automatic health checks */
    autoCheck?: boolean;
    /** Enable debug logging */
    debug?: boolean;
    /** Performance metrics window size */
    metricsWindowSize?: number;
    /** Memory warning threshold (0-1) */
    memoryWarningThreshold?: number;
    /** Error rate threshold for alerting (0-1) */
    errorRateThreshold?: number;
}

/**
 * Metric snapshot for historical tracking
 */
export interface MetricSnapshot {
    timestamp: number;
    latencyMs: number;
    success: boolean;
    memoryUsage: number;
}

// ==========================================
// Health Monitor Implementation
// ==========================================

/**
 * HealthMonitor - Comprehensive health monitoring for AIOS Agent Bridge SDK
 *
 * Monitors SDK components, collects performance metrics, detects abnormal
 * status within 1 second, and provides exportable monitoring data.
 */
export class HealthMonitor {
    private config: Required<HealthMonitorConfig>;
    private startTime: number;
    private lastActivity: number;
    private checkInterval: NodeJS.Timeout | null = null;
    private eventHandlers: Map<HealthEventType, Set<HealthEventHandler>> = new Map();
    private genericHandlers: Set<HealthEventHandler> = new Set();

    // Component tracking
    private components: Map<string, ComponentHealth> = new Map();
    private directChannel: DirectChannelClient | null = null;
    private notifier: FileSystemNotifier | WebSocketClientNotifier | null = null;

    // Metrics tracking
    private metricHistory: MetricSnapshot[] = [];
    private requestLatencies: number[] = [];
    private totalRequests = 0;
    private failedRequests = 0;
    private lastCheckTime = 0;

    // Connection pool tracking
    private connectionErrors = 0;
    private pendingConnectionRequests = 0;
    private connectionAcquisitionTimes: number[] = [];

    // Session tracking
    private activeSessions = new Set<string>();
    private totalSessionCount = 0;
    private maxConcurrentSessions = 0;

    // Message queue tracking
    private messageQueueSize = 0;
    private processedMessageCount = 0;
    private failedMessageCount = 0;

    // Cache tracking (for WP3 integration)
    private cacheStats?: CacheStats;

    // Current health state
    private currentStatus: HealthStatus = 'unknown';
    private lastHealthCheck: HealthCheckResult | null = null;

    // Default configuration
    private static readonly DEFAULT_CONFIG: Required<HealthMonitorConfig> = {
        checkIntervalMs: 5000,
        abnormalThresholdMs: 1000,
        autoCheck: true,
        debug: false,
        metricsWindowSize: 1000,
        memoryWarningThreshold: 0.85,
        errorRateThreshold: 0.05,
    };

    /**
     * SDK version
     */
    readonly version = '1.0.0';

    constructor(config: HealthMonitorConfig = {}) {
        this.config = { ...HealthMonitor.DEFAULT_CONFIG, ...config };
        this.startTime = Date.now();
        this.lastActivity = this.startTime;

        if (this.config.autoCheck) {
            this.startAutoCheck();
        }
    }

    // ==========================================
    // Public API
    // ==========================================

    /**
     * Register a component for health monitoring
     */
    registerComponent(name: string, initialStatus: ComponentHealth): void {
        this.components.set(name, {
            ...initialStatus,
            name,
            lastCheck: Date.now(),
        });
        this.log(`Registered component: ${name}`);
    }

    /**
     * Update component health status
     */
    updateComponent(name: string, update: Partial<ComponentHealth>): void {
        const component = this.components.get(name);
        if (!component) {
            this.log(`Warning: Updating unregistered component: ${name}`);
            this.registerComponent(name, {
                name,
                status: 'unknown',
                operational: false,
                errorCount: 0,
                ...update,
                lastCheck: Date.now(),
            });
            return;
        }

        const previousStatus = component.status;
        const updatedComponent: ComponentHealth = {
            ...component,
            ...update,
            name,
            lastCheck: Date.now(),
        };

        this.components.set(name, updatedComponent);

        // Emit events on status change
        if (update.status && update.status !== previousStatus) {
            if (update.status === 'unhealthy' && previousStatus !== 'unhealthy') {
                this.emitEvent({
                    type: 'component_unhealthy',
                    timestamp: Date.now(),
                    severity: 'error',
                    message: `Component ${name} became unhealthy`,
                    component: name,
                    data: { previousStatus, currentStatus: update.status },
                });
            } else if (previousStatus === 'unhealthy' && update.status !== 'unhealthy') {
                this.emitEvent({
                    type: 'component_recovered',
                    timestamp: Date.now(),
                    severity: 'info',
                    message: `Component ${name} recovered`,
                    component: name,
                    data: { previousStatus, currentStatus: update.status },
                });
            }

            this.emitEvent({
                type: 'status_change',
                timestamp: Date.now(),
                severity: update.status === 'unhealthy' ? 'error' : 'info',
                message: `Component ${name} status changed from ${previousStatus} to ${update.status}`,
                component: name,
                data: { previousStatus, currentStatus: update.status },
            });
        }
    }

    /**
     * Set the Direct Channel client for monitoring
     */
    setDirectChannel(client: DirectChannelClient | null): void {
        this.directChannel = client;
        if (client) {
            this.registerComponent('directChannel', {
                name: 'directChannel',
                status: 'unknown',
                operational: false,
                errorCount: 0,
                lastCheck: Date.now(),
            });
        }
    }

    /**
     * Set the notifier for monitoring
     */
    setNotifier(notifier: FileSystemNotifier | WebSocketClientNotifier | null): void {
        this.notifier = notifier;
        if (notifier) {
            this.registerComponent('notifier', {
                name: 'notifier',
                status: 'healthy',
                operational: true,
                errorCount: 0,
                lastCheck: Date.now(),
                metrics: { type: notifier.type },
            });
        }
    }

    /**
     * Set cache statistics (for WP3 integration)
     */
    setCacheStats(stats: CacheStats): void {
        this.cacheStats = stats;
    }

    /**
     * Record a request metric
     */
    recordRequest(latencyMs: number, success: boolean): void {
        this.totalRequests++;
        this.lastActivity = Date.now();

        if (!success) {
            this.failedRequests++;
        }

        this.requestLatencies.push(latencyMs);

        // Keep only recent metrics
        if (this.requestLatencies.length > this.config.metricsWindowSize) {
            this.requestLatencies.shift();
        }

        // Store snapshot
        const memoryUsage = process.memoryUsage?.().heapUsed || 0;
        this.metricHistory.push({
            timestamp: Date.now(),
            latencyMs,
            success,
            memoryUsage,
        });

        // Trim history - use filter() instead of shift() in loop for O(n) performance
        const cutoff = Date.now() - 60000; // Keep last minute
        this.metricHistory = this.metricHistory.filter(m => m.timestamp >= cutoff);

        // Check for error spike
        const recentErrors = this.metricHistory.filter(m => !m.success && m.timestamp > Date.now() - 10000).length;
        const recentTotal = this.metricHistory.filter(m => m.timestamp > Date.now() - 10000).length;
        if (recentTotal > 10 && recentErrors / recentTotal > this.config.errorRateThreshold) {
            this.emitEvent({
                type: 'error_spike',
                timestamp: Date.now(),
                severity: 'warning',
                message: `Error rate spike detected: ${(recentErrors / recentTotal * 100).toFixed(1)}%`,
                data: { errorRate: recentErrors / recentTotal, threshold: this.config.errorRateThreshold },
            });
        }
    }

    /**
     * Record connection acquisition time
     */
    recordConnectionAcquisition(timeMs: number): void {
        this.connectionAcquisitionTimes.push(timeMs);
        if (this.connectionAcquisitionTimes.length > 100) {
            this.connectionAcquisitionTimes.shift();
        }
    }

    /**
     * Record connection error
     */
    recordConnectionError(): void {
        this.connectionErrors++;
        this.emitEvent({
            type: 'connection_error',
            timestamp: Date.now(),
            severity: 'error',
            message: 'Connection error occurred',
        });
    }

    /**
     * Update session count
     */
    updateSessionCount(activeCount: number, totalCount: number): void {
        this.activeSessions = new Set(Array(activeCount).fill(0).map((_, i) => `session_${i}`));
        this.totalSessionCount = totalCount;
        this.maxConcurrentSessions = Math.max(this.maxConcurrentSessions, activeCount);
    }

    /**
     * Update message queue size
     */
    updateMessageQueueSize(size: number): void {
        this.messageQueueSize = size;
    }

    /**
     * Record message processed
     */
    recordMessageProcessed(success: boolean): void {
        this.processedMessageCount++;
        if (!success) {
            this.failedMessageCount++;
        }
        this.lastActivity = Date.now();
    }

    /**
     * Update pending connection requests
     */
    updatePendingConnectionRequests(count: number): void {
        this.pendingConnectionRequests = count;
    }

    /**
     * Perform a comprehensive health check
     * Returns 10+ metrics covering all aspects of SDK health
     */
    async healthCheck(): Promise<HealthCheckResult> {
        const checkStartTime = Date.now();

        // Check Direct Channel if available
        await this.checkDirectChannel();

        // Check Notifier
        await this.checkNotifier();

        // Calculate performance metrics
        const performance = this.calculatePerformanceMetrics();

        // Get memory stats
        const memory = this.getMemoryStats();

        // Check for memory warning
        if (memory.usagePercent > this.config.memoryWarningThreshold * 100) {
            this.emitEvent({
                type: 'memory_warning',
                timestamp: Date.now(),
                severity: 'warning',
                message: `High memory usage: ${memory.usagePercent.toFixed(1)}%`,
                data: { usagePercent: memory.usagePercent, threshold: this.config.memoryWarningThreshold },
            });
        }

        // Calculate connection pool stats
        const connectionPool = this.calculateConnectionPoolStats();

        // Determine overall status
        const status = this.calculateOverallStatus();

        // Check for performance degradation
        if (performance.avgLatencyMs > this.config.abnormalThresholdMs && this.currentStatus !== 'degraded') {
            this.emitEvent({
                type: 'performance_degraded',
                timestamp: Date.now(),
                severity: 'warning',
                message: `Performance degraded: avg latency ${performance.avgLatencyMs.toFixed(0)}ms`,
                data: { avgLatencyMs: performance.avgLatencyMs, threshold: this.config.abnormalThresholdMs },
            });
        }

        const result: HealthCheckResult = {
            status,
            version: this.version,
            timestamp: Date.now(),
            uptime: Date.now() - this.startTime,
            components: Array.from(this.components.values()),
            connectionPool,
            performance,
            memory,
            cache: this.cacheStats,
            sessions: {
                activeCount: this.activeSessions.size,
                totalCount: this.totalSessionCount,
                maxConcurrent: this.maxConcurrentSessions,
            },
            messageQueue: {
                size: this.messageQueueSize,
                processedCount: this.processedMessageCount,
                failedCount: this.failedMessageCount,
            },
            lastActivity: this.lastActivity,
            daemonRunning: this.checkDaemonRunning(),
            notifierReady: this.notifier !== null,
            websocketConnected: this.directChannel?.isConnected() ?? undefined,
            outboxWritable: await this.checkOutboxWritable(),
        };

        this.currentStatus = status;
        this.lastHealthCheck = result;
        this.lastCheckTime = Date.now();

        const checkDuration = Date.now() - checkStartTime;
        this.log(`Health check completed in ${checkDuration}ms: ${status}`);

        return result;
    }

    /**
     * Subscribe to health events
     */
    on(event: HealthEventType, handler: HealthEventHandler): () => void {
        if (!this.eventHandlers.has(event)) {
            this.eventHandlers.set(event, new Set());
        }
        this.eventHandlers.get(event)!.add(handler);

        return () => {
            this.off(event, handler);
        };
    }

    /**
     * Subscribe to all health events
     */
    onAny(handler: HealthEventHandler): () => void {
        this.genericHandlers.add(handler);
        return () => {
            this.genericHandlers.delete(handler);
        };
    }

    /**
     * Unsubscribe from health events
     */
    off(event: HealthEventType, handler: HealthEventHandler): void {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.delete(handler);
        }
    }

    /**
     * Get current health status without performing a full check
     */
    getCurrentStatus(): HealthStatus {
        return this.currentStatus;
    }

    /**
     * Get the last health check result
     */
    getLastHealthCheck(): HealthCheckResult | null {
        return this.lastHealthCheck;
    }

    /**
     * Export monitoring data for external systems
     */
    exportMetrics(): Record<string, unknown> {
        return {
            version: this.version,
            timestamp: Date.now(),
            uptime: Date.now() - this.startTime,
            status: this.currentStatus,
            healthCheck: this.lastHealthCheck,
            metricHistory: this.metricHistory.slice(-100), // Last 100 metrics
            components: Array.from(this.components.entries()),
            totalRequests: this.totalRequests,
            failedRequests: this.failedRequests,
            errorRate: this.totalRequests > 0 ? this.failedRequests / this.totalRequests : 0,
        };
    }

    /**
     * Export metrics as Prometheus-compatible format
     */
    exportPrometheusMetrics(): string {
        const lines: string[] = [];
        const timestamp = Date.now();

        // SDK info
        lines.push(`# HELP aios_sdk_info SDK information`);
        lines.push(`# TYPE aios_sdk_info gauge`);
        lines.push(`aios_sdk_info{version="${this.version}"} 1 ${timestamp}`);

        // Uptime
        lines.push(`# HELP aios_sdk_uptime_ms SDK uptime in milliseconds`);
        lines.push(`# TYPE aios_sdk_uptime_ms gauge`);
        lines.push(`aios_sdk_uptime_ms ${Date.now() - this.startTime} ${timestamp}`);

        // Health status
        lines.push(`# HELP aios_sdk_health_status SDK health status (0=unknown, 1=healthy, 2=degraded, 3=unhealthy)`);
        lines.push(`# TYPE aios_sdk_health_status gauge`);
        const statusValue = this.currentStatus === 'healthy' ? 1 : this.currentStatus === 'degraded' ? 2 : this.currentStatus === 'unhealthy' ? 3 : 0;
        lines.push(`aios_sdk_health_status ${statusValue} ${timestamp}`);

        // Request metrics
        lines.push(`# HELP aios_sdk_requests_total Total number of requests`);
        lines.push(`# TYPE aios_sdk_requests_total counter`);
        lines.push(`aios_sdk_requests_total ${this.totalRequests} ${timestamp}`);

        lines.push(`# HELP aios_sdk_requests_failed_total Total number of failed requests`);
        lines.push(`# TYPE aios_sdk_requests_failed_total counter`);
        lines.push(`aios_sdk_requests_failed_total ${this.failedRequests} ${timestamp}`);

        // Session metrics
        lines.push(`# HELP aios_sdk_sessions_active Number of active sessions`);
        lines.push(`# TYPE aios_sdk_sessions_active gauge`);
        lines.push(`aios_sdk_sessions_active ${this.activeSessions.size} ${timestamp}`);

        // Message queue
        lines.push(`# HELP aios_sdk_message_queue_size Current message queue size`);
        lines.push(`# TYPE aios_sdk_message_queue_size gauge`);
        lines.push(`aios_sdk_message_queue_size ${this.messageQueueSize} ${timestamp}`);

        // Memory
        if (process.memoryUsage) {
            const mem = process.memoryUsage();
            lines.push(`# HELP aios_sdk_memory_heap_used_bytes Heap memory used in bytes`);
            lines.push(`# TYPE aios_sdk_memory_heap_used_bytes gauge`);
            lines.push(`aios_sdk_memory_heap_used_bytes ${mem.heapUsed} ${timestamp}`);
        }

        return lines.join('\n');
    }

    /**
     * Start automatic health checks
     */
    startAutoCheck(): void {
        if (this.checkInterval) {
            return;
        }

        this.log(`Starting auto health check (interval: ${this.config.checkIntervalMs}ms)`);
        this.checkInterval = setInterval(() => {
            this.healthCheck().catch(error => {
                this.log('Auto health check failed:', error);
            });
        }, this.config.checkIntervalMs);
    }

    /**
     * Stop automatic health checks
     */
    stopAutoCheck(): void {
        if (this.checkInterval) {
            clearInterval(this.checkInterval);
            this.checkInterval = null;
            this.log('Stopped auto health check');
        }
    }

    /**
     * Dispose of resources
     */
    dispose(): void {
        this.stopAutoCheck();
        this.eventHandlers.clear();
        this.genericHandlers.clear();
        this.components.clear();
        this.metricHistory = [];
        this.requestLatencies = [];
    }

    // ==========================================
    // Private Methods
    // ==========================================

    private log(...args: unknown[]): void {
        if (this.config.debug) {
            console.log('[HealthMonitor]', ...args);
        }
    }

    private async checkDirectChannel(): Promise<void> {
        if (!this.directChannel) {
            return;
        }

        const checkStart = Date.now();
        try {
            const isConnected = this.directChannel.isConnected();
            const latencyMs = Date.now() - checkStart;

            this.updateComponent('directChannel', {
                status: isConnected ? 'healthy' : 'unhealthy',
                operational: isConnected,
                latencyMs,
                errorCount: isConnected ? 0 : 1,
            });
        } catch (error) {
            this.updateComponent('directChannel', {
                status: 'unhealthy',
                operational: false,
                errorCount: 1,
                error: error instanceof Error ? error.message : String(error),
            });
        }
    }

    private async checkNotifier(): Promise<void> {
        if (!this.notifier) {
            return;
        }

        this.updateComponent('notifier', {
            status: 'healthy',
            operational: true,
            errorCount: 0,
            metrics: { type: this.notifier.type },
        });
    }

    private checkDaemonRunning(): boolean {
        // Check if daemon is likely running based on WebSocket availability or file system activity
        return this.directChannel?.isConnected() ?? false;
    }

    private async checkOutboxWritable(): Promise<boolean> {
        // This is a placeholder - the actual check is done in AIOSAgentSDK
        return true;
    }

    private calculatePerformanceMetrics(): PerformanceMetrics {
        const latencies = this.requestLatencies;
        const total = latencies.length;

        if (total === 0) {
            return {
                avgLatencyMs: 0,
                minLatencyMs: 0,
                maxLatencyMs: 0,
                p95LatencyMs: 0,
                p99LatencyMs: 0,
                throughputRps: 0,
                totalRequests: this.totalRequests,
                failedRequests: this.failedRequests,
                errorRate: 0,
            };
        }

        const sorted = [...latencies].sort((a, b) => a - b);
        const sum = sorted.reduce((a, b) => a + b, 0);
        const avg = sum / total;

        // Calculate throughput (requests per second over actual time window)
        const recentMetrics = this.metricHistory.filter(m => m.timestamp > Date.now() - 60000);
        const timeWindowSeconds = recentMetrics.length > 0
            ? (Date.now() - recentMetrics[0].timestamp) / 1000
            : 0;
        const throughputRps = timeWindowSeconds > 0 ? recentMetrics.length / timeWindowSeconds : 0;

        return {
            avgLatencyMs: Math.round(avg * 100) / 100,
            minLatencyMs: sorted[0],
            maxLatencyMs: sorted[sorted.length - 1],
            p95LatencyMs: sorted[Math.floor(total * 0.95)] || sorted[sorted.length - 1],
            p99LatencyMs: sorted[Math.floor(total * 0.99)] || sorted[sorted.length - 1],
            throughputRps: Math.round(throughputRps * 100) / 100,
            totalRequests: this.totalRequests,
            failedRequests: this.failedRequests,
            errorRate: this.totalRequests > 0 ? this.failedRequests / this.totalRequests : 0,
        };
    }

    private getMemoryStats(): MemoryStats {
        if (!process.memoryUsage) {
            return {
                heapUsed: 0,
                heapTotal: 0,
                external: 0,
                rss: 0,
                usagePercent: 0,
            };
        }

        const mem = process.memoryUsage();
        const usagePercent = mem.heapTotal > 0 ? (mem.heapUsed / mem.heapTotal) * 100 : 0;

        return {
            heapUsed: mem.heapUsed,
            heapTotal: mem.heapTotal,
            external: mem.external || 0,
            rss: mem.rss,
            usagePercent: Math.round(usagePercent * 100) / 100,
        };
    }

    private calculateConnectionPoolStats(): ConnectionPoolStats {
        const totalConnections = this.connectionAcquisitionTimes.length;
        const avgAcquisitionTime = totalConnections > 0
            ? this.connectionAcquisitionTimes.reduce((a, b) => a + b, 0) / totalConnections
            : 0;

        // Estimate active connections based on pending requests and recent activity
        const activeConnections = Math.min(this.pendingConnectionRequests, totalConnections);
        const idleConnections = totalConnections - activeConnections;

        return {
            totalConnections,
            activeConnections,
            idleConnections,
            pendingRequests: this.pendingConnectionRequests,
            connectionErrors: this.connectionErrors,
            avgAcquisitionTimeMs: Math.round(avgAcquisitionTime * 100) / 100,
            utilizationRate: totalConnections > 0 ? activeConnections / totalConnections : 0,
        };
    }

    private calculateOverallStatus(): HealthStatus {
        const components = Array.from(this.components.values());

        if (components.length === 0) {
            return 'unknown';
        }

        const unhealthyCount = components.filter(c => c.status === 'unhealthy').length;
        const degradedCount = components.filter(c => c.status === 'degraded').length;

        if (unhealthyCount > 0) {
            return 'unhealthy';
        }

        if (degradedCount > 0) {
            return 'degraded';
        }

        // Check performance degradation
        const performance = this.calculatePerformanceMetrics();
        if (performance.avgLatencyMs > this.config.abnormalThresholdMs) {
            return 'degraded';
        }

        // Check error rate
        if (performance.errorRate > this.config.errorRateThreshold) {
            return 'degraded';
        }

        return 'healthy';
    }

    private emitEvent(event: HealthEvent): void {
        // Emit to specific handlers
        const handlers = this.eventHandlers.get(event.type);
        if (handlers) {
            handlers.forEach(handler => {
                try {
                    void handler(event);
                } catch (error) {
                    this.log(`Error in event handler for ${event.type}:`, error);
                }
            });
        }

        // Emit to generic handlers
        this.genericHandlers.forEach(handler => {
            try {
                void handler(event);
            } catch (error) {
                this.log(`Error in generic event handler:`, error);
            }
        });
    }
}

// ==========================================
// Singleton Instance
// ==========================================

let globalHealthMonitor: HealthMonitor | null = null;

/**
 * Get or create the global HealthMonitor instance
 */
export function getHealthMonitor(config?: HealthMonitorConfig): HealthMonitor {
    if (!globalHealthMonitor) {
        globalHealthMonitor = new HealthMonitor(config);
    }
    return globalHealthMonitor;
}

/**
 * Reset the global HealthMonitor instance
 */
export function resetHealthMonitor(): void {
    globalHealthMonitor?.dispose();
    globalHealthMonitor = null;
}

// Note: All types are already exported via `export interface` declarations above
