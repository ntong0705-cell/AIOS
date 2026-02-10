import type { Receipt } from '@/services/kernel/courier';

/**
 * Notification event types for the Agent Bridge system.
 * These events represent key lifecycle moments in mail processing.
 */
export type NotificationType =
    | 'processing_started'
    | 'receipt_ready'
    | 'error'
    | 'timeout';

/**
 * Event payload for notification callbacks.
 * Contains contextual information about the mail processing state.
 */
export interface NotificationEvent {
    type: NotificationType;
    mailId: string;
    sessionId: string;
    receipt?: Receipt;
    timestamp: number;
    metadata?: Record<string, unknown>;
}

/**
 * Options for sending mail through the Agent Bridge SDK.
 */
export interface SendOptions {
    /**
     * Target session ID. If not provided, a new session will be created.
     */
    sessionId?: string;

    /**
     * Timeout in milliseconds for the mail processing.
     * @default 60000
     */
    timeout?: number;

    /**
     * Priority level for the mail.
     * @default 'normal'
     */
    priority?: 'low' | 'normal' | 'high';

    /**
     * Additional metadata to attach to the mail.
     */
    metadata?: Record<string, unknown>;

    /**
     * Whether to wait for the receipt synchronously.
     * @default false
     */
    sync?: boolean;

    /**
     * Whether to wait for completion (alias for sync).
     * @default false
     */
    waitForCompletion?: boolean;

    /**
     * Progress callback for tracking mail processing status.
     */
    onProgress?: (status: 'queued' | 'processing' | 'completed' | 'failed') => void;
}

/**
 * Result of a successful mail send operation.
 */
export interface SendResult {
    /**
     * Unique identifier for the sent mail.
     */
    mailId: string;

    /**
     * Session ID associated with the mail.
     */
    sessionId: string;

    /**
     * Timestamp when the mail was accepted.
     */
    timestamp: number;

    /**
     * The receipt, if sync mode was used and processing completed.
     */
    receipt?: Receipt;

    /**
     * Current status of the mail.
     */
    status: 'queued' | 'processing' | 'completed' | 'failed';
}

/**
 * Configuration options for the Agent Bridge SDK.
 */
export interface BridgeConfig {
    /**
     * Base URL for the AIOS kernel API.
     */
    baseUrl: string;

    /**
     * API key for authentication.
     */
    apiKey?: string;

    /**
     * Default timeout for operations.
     * @default 60000
     */
    defaultTimeout?: number;

    /**
     * Enable debug logging.
     * @default false
     */
    debug?: boolean;

    /**
     * Retry configuration for failed operations.
     */
    retry?: {
        maxAttempts: number;
        backoffMs: number;
    };
}

/**
 * Callback function type for notification subscriptions.
 */
export type NotificationCallback = (event: NotificationEvent) => void | Promise<void>;

/**
 * Subscription handle for managing notification listeners.
 */
export interface SubscriptionHandle {
    /**
     * Unsubscribe from notifications.
     */
    unsubscribe(): void;
}
