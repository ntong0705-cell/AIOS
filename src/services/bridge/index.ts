/**
 * AIOS Agent Bridge
 *
 * The bridge between the AIOS Kernel and external agents/DevTools.
 * Provides messaging, caching, health monitoring, and SDK access.
 */

// Core Courier
export { EnhancedCourier } from './enhanced-courier';

// Types
export type {
    NotificationType,
    NotificationEvent,
    SendOptions,
    SendResult,
    BridgeConfig,
    NotificationCallback,
    SubscriptionHandle,
} from './types';

// Errors
export {
    AIOSAgentError,
    AIOSAgentTimeoutError,
    AIOSAgentNetworkError,
    AIOSAgentProcessingError,
    AIOSAgentInitializationError,
    isAIOSAgentError,
    isAIOSAgentTimeoutError,
    isAIOSAgentNetworkError,
    isAIOSAgentProcessingError,
} from './errors';

// Cache
export {
    LRUCache,
    DevToolsCache,
    SMART_TTL,
    DEFAULT_DEVTOOLS_CACHE_CONFIG,
} from './cache';
export type {
    LRUCacheConfig,
    LRUCacheStats,
    CacheConfig,
    CacheStats,
} from './cache';

// Health
export {
    HealthMonitor,
    getHealthMonitor,
    resetHealthMonitor,
} from './health';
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
} from './health';

// Notifiers
export {
    FileSystemNotifier,
    WebSocketNotifier,
    WebSocketClientNotifier,
    HTTPCallbackNotifier,
} from './notifiers';
export type {
    INotifier,
    NotifierFactory,
    NotifierRegistry,
    NotifierManagerConfig,
} from './notifiers';

// Session
export { SessionPoolManager, SessionManager } from './session';
export type {
    SessionManagerConfig,
    SessionMetrics,
    PoolStats,
} from './session';

// SDK
export { AIOSAgentSDK } from './sdk';
export type { SDKConfig } from './sdk';
export { AIOSDevTools, SessionInspector } from './sdk';
export type { DevToolsDirectConfig } from './sdk';
export type { ContextAudit, NeuralTrace, MetabolicROI, SimulationReport } from './sdk';

// Channels
export { DirectChannelServer, DirectChannelClient } from './channel/direct';
