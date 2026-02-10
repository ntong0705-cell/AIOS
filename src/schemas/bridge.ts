/**
 * AIOS Bridge Types
 *
 * Re-exports Agent Bridge type definitions from the bridge module.
 * Provides a convenient schema-level access point for bridge types.
 */

export type {
  BridgeConfig,
  SendOptions,
  SendResult,
  NotificationType,
  NotificationEvent,
  NotificationCallback,
  SubscriptionHandle,
} from '@/services/bridge/types';
