/**
 * AIOS Agent Bridge SDK
 *
 * Provides a high-level interface for external agents to communicate with AIOS
 * through the file system-based message bus.
 *
 * @example
 * ```typescript
 * import { AIOSAgentSDK } from '@aios/agent-bridge/sdk';
 *
 * const sdk = new AIOSAgentSDK({
 *   busRoot: 'aios_bus',
 *   timeout: 60000
 * });
 *
 * const result = await sdk.send('Hello AIOS', {
 *   waitForCompletion: true
 * });
 *
 * console.log(result.receipt);
 * ```
 */

export { AIOSAgentSDK } from './aios-agent-sdk';
export type { SDKConfig } from './aios-agent-sdk';

// Export DevTools SDK
export { AIOSDevTools, SessionInspector } from './devtools';
export type { DevToolsDirectConfig } from './devtools';
export type { ContextAudit, NeuralTrace, MetabolicROI, SimulationReport } from './devtools/types';

// Export Direct Channel
export {
    DirectChannelServer,
    DirectChannelClient,
    getDirectChannelServer,
    resetDirectChannelServer,
} from '../channel/direct';
export type {
    DirectChannelConfig,
    DirectChannelClientConfig,
    DirectChannelMethod,
    DirectChannelStats,
} from '../channel/direct';
// Note: DirectChannelRequest and DirectChannelResponse are imported from protocol/schemas
export type { DirectChannelRequest, DirectChannelResponse } from '@/schemas/validation/direct-channel';
export { DirectChannelErrorCode } from '../channel/direct';

// Re-export error types
export {
    AIOSAgentError,
    AIOSAgentTimeoutError,
    AIOSAgentNetworkError,
    AIOSAgentProcessingError,
    AIOSAgentInitializationError,
    isAIOSAgentError,
    isAIOSAgentTimeoutError,
    isAIOSAgentNetworkError,
    isAIOSAgentProcessingError
} from '../errors';

// Re-export types from protocol
export type { Receipt, Mail } from '@/services/kernel/courier';
export type { ISession, StructuredReceipt } from '@/schemas/core';
export type { SendOptions, SendResult } from '../types';

// Export receipt parsing helper
export { extractReceiptData } from '@/services/kernel/courier';

// Export Health Monitor
export {
    HealthMonitor,
    getHealthMonitor,
    resetHealthMonitor,
} from '../health';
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
} from '../health/monitor';
// Note: CacheStats is intentionally not re-exported to avoid conflict with cache module's CacheStats
