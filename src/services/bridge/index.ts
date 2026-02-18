/**
 * Agent Bridge Module
 *
 * Provides SDK, direct channel, courier, and session management
 * for external agent integration.
 */

// SDK
export { AIOSAgentSDK } from './sdk';
export type { SDKConfig } from './sdk';

// DevTools
export { AIOSDevTools, SessionInspector } from './sdk';
export type { DevToolsDirectConfig } from './sdk';

// Direct Channel
export {
  DirectChannelServer,
  DirectChannelClient,
  getDirectChannelServer,
  DirectChannelErrorCode,
} from './channel/direct';
export type { DirectChannelConfig, DirectChannelStats, DirectChannelClientConfig } from './channel/direct';

// Enhanced Courier
export { EnhancedCourier } from './enhanced-courier';

// Session Management
export { SessionPoolManager } from './session/manager';

// Types from bridge
export type {
  NotificationType,
  NotificationEvent,
  SendOptions,
  SendResult,
  BridgeConfig,
  NotificationCallback,
  SubscriptionHandle,
} from './types';

// Receipt/Mail from kernel courier
export type { Receipt, Mail } from '../kernel/courier';
export { extractReceiptData } from '../kernel/courier';
