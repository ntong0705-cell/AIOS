/**
 * Health Module - SDK Health & Monitoring
 *
 * Provides comprehensive health monitoring for the AIOS Agent Bridge SDK.
 *
 * @example
 * ```typescript
 * import { HealthMonitor, getHealthMonitor } from './health';
 *
 * const monitor = getHealthMonitor({ autoCheck: true });
 *
 * // Perform health check
 * const health = await monitor.healthCheck();
 * console.log('SDK Status:', health.status);
 * console.log('Components:', health.components);
 * console.log('Performance:', health.performance);
 *
 * // Subscribe to health events
 * monitor.on('component_unhealthy', (event) => {
 *   console.error('Component unhealthy:', event.component);
 * });
 *
 * // Export metrics
 * const metrics = monitor.exportMetrics();
 * const prometheusMetrics = monitor.exportPrometheusMetrics();
 * ```
 */

export {
    // Main class
    HealthMonitor,

    // Singleton functions
    getHealthMonitor,
    resetHealthMonitor,
} from './monitor';

// Export all types
export type {
    HealthStatus,
    ComponentHealth,
    ConnectionPoolStats,
    PerformanceMetrics,
    MemoryStats,
    HealthCheckResult,
    HealthEvent,
    HealthEventType,
    HealthEventHandler,
    HealthMonitorConfig,
    MetricSnapshot,
} from './monitor';

// Note: CacheStats is intentionally not re-exported to avoid conflict with cache module's CacheStats
