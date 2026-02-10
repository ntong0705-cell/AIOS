/**
 * Notifier System - Module B
 *
 * This module provides three notification mechanisms for the Agent Bridge:
 *
 * 1. FileSystemNotifier - Uses filesystem-based notifications via .notify files
 * 2. WebSocketNotifier - Real-time notifications via WebSocket connections
 * 3. HTTPCallbackNotifier - HTTP POST callbacks to registered URLs
 *
 * All notifiers implement the INotifier interface from './base'.
 */

export type { INotifier, NotifierFactory, NotifierRegistry, NotifierManagerConfig } from './base';
export { FileSystemNotifier } from './filesystem';
export { WebSocketNotifier } from './websocket';
export { WebSocketClientNotifier } from './websocket-client';
export { HTTPCallbackNotifier } from './http-callback';

// Re-export types for convenience
export type {
    NotificationEvent,
    NotificationType,
    NotificationCallback,
    SubscriptionHandle
} from '../types';
