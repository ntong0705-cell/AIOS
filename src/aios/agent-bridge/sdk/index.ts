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

export { AIOSAgentSDK } from './AIOSAgentSDK';
export type { SDKConfig } from './AIOSAgentSDK';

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
export type { Receipt, Mail } from '../../kernel/courier';
export type { ISession } from '../../protocol/core';
export type { SendOptions, SendResult } from '../types';
