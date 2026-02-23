/**
 * Agent Bridge Feature - Facade Entry Point
 *
 * Thin re-export layer that surfaces the public API of the bridge service
 * (`@/services/bridge`) for external consumers. No new logic lives here;
 * everything is a pass-through re-export.
 */

// ---------------------------------------------------------------------------
// SDK
// ---------------------------------------------------------------------------
export { AIOSAgentSDK } from '@/services/bridge/sdk';
export type { SDKConfig } from '@/services/bridge/sdk';

// DevTools SDK
export { AIOSDevTools, SessionInspector } from '@/services/bridge/sdk';
export type { DevToolsDirectConfig } from '@/services/bridge/sdk';
export type {
    ContextAudit,
    NeuralTrace,
    MetabolicROI,
    SimulationReport,
} from '@/services/bridge/sdk';

// ---------------------------------------------------------------------------
// Direct Channel (server, client, singletons)
// ---------------------------------------------------------------------------
export {
    DirectChannelServer,
    DirectChannelClient,
    getDirectChannelServer,
    resetDirectChannelServer,
} from '@/services/bridge/channel/direct';
export type {
    DirectChannelConfig,
    DirectChannelClientConfig,
    DirectChannelMethod,
    DirectChannelStats,
} from '@/services/bridge/channel/direct';
export { DirectChannelErrorCode } from '@/services/bridge/channel/direct';
export type {
    DirectChannelRequest,
    DirectChannelResponse,
} from '@/schemas/validation/direct-channel';

// ---------------------------------------------------------------------------
// Core types (bridge config, send options/result, notifications)
// ---------------------------------------------------------------------------
export type {
    BridgeConfig,
    SendOptions,
    SendResult,
    NotificationType,
    NotificationEvent,
    NotificationCallback,
    SubscriptionHandle,
} from '@/services/bridge/types';

// ---------------------------------------------------------------------------
// Enhanced Courier
// ---------------------------------------------------------------------------
export { EnhancedCourier } from '@/services/bridge/enhanced-courier';

// ---------------------------------------------------------------------------
// Error classes & guards
// ---------------------------------------------------------------------------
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
} from '@/services/bridge/errors';

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------
export {
    LRUCache,
    DevToolsCache,
    SMART_TTL,
    DEFAULT_DEVTOOLS_CACHE_CONFIG,
} from '@/services/bridge/cache';
export type {
    LRUCacheConfig,
    LRUCacheStats,
    CacheConfig,
    CacheStats,
} from '@/services/bridge/cache';

// ---------------------------------------------------------------------------
// Health Monitor
// ---------------------------------------------------------------------------
export {
    HealthMonitor,
    getHealthMonitor,
    resetHealthMonitor,
} from '@/services/bridge/health';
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
} from '@/services/bridge/health';

// ---------------------------------------------------------------------------
// Notifiers
// ---------------------------------------------------------------------------
export {
    FileSystemNotifier,
    WebSocketNotifier,
    WebSocketClientNotifier,
    HTTPCallbackNotifier,
} from '@/services/bridge/notifiers';
export type {
    INotifier,
    NotifierFactory,
    NotifierRegistry,
    NotifierManagerConfig,
} from '@/services/bridge/notifiers';

// ---------------------------------------------------------------------------
// Session Pool & Manager
// ---------------------------------------------------------------------------
export { SessionPoolManager } from '@/services/bridge/session/manager';
export { SessionPoolManager as SessionManager } from '@/services/bridge/session/manager';
export type {
    SessionManagerConfig,
    SessionMetrics,
    PoolStats,
} from '@/services/bridge/session/manager';

// ---------------------------------------------------------------------------
// Protocol / kernel types re-exported through the SDK barrel
// ---------------------------------------------------------------------------
export type { Receipt, Mail } from '@/services/kernel/courier';
export type { ISession, StructuredReceipt } from '@/schemas/core';
export { extractReceiptData } from '@/services/kernel/courier';
