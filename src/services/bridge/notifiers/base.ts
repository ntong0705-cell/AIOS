import type { Receipt } from '@/services/kernel/courier';
import type { NotificationEvent, NotificationCallback } from '../types';

/**
 * Base interface for all notification providers.
 * Implementations handle different notification channels (WebSocket, SSE, polling, etc.)
 */
export interface INotifier {
    /**
     * Unique identifier for the notifier type.
     * Examples: 'websocket', 'sse', 'polling', 'webhook'
     */
    readonly type: string;

    /**
     * Initialize the notifier with configuration.
     * Must be called before using other methods.
     * @param config - Configuration specific to the notifier implementation
     */
    initialize(config: Record<string, unknown>): Promise<void>;

    /**
     * Send a notification for a completed mail.
     * @param mailId - The ID of the mail being notified about
     * @param receipt - The receipt containing processing results
     */
    notify(mailId: string, receipt: Receipt): Promise<void>;

    /**
     * Check if this notifier is supported in the current environment.
     * @returns true if the notifier can function in this environment
     */
    isSupported(): boolean;

    /**
     * Clean up resources and close connections.
     * Should be called when the notifier is no longer needed.
     */
    dispose(): Promise<void>;
}

/**
 * Type for notification callback functions.
 * @deprecated Use NotificationCallback from '../types' instead
 */
export type { NotificationCallback };

/**
 * Factory function type for creating notifier instances.
 */
export type NotifierFactory = () => INotifier;

/**
 * Registry of available notifier factories.
 */
export interface NotifierRegistry {
    /**
     * Register a notifier factory.
     * @param type - The notifier type identifier
     * @param factory - Factory function that creates notifier instances
     */
    register(type: string, factory: NotifierFactory): void;

    /**
     * Create a notifier instance by type.
     * @param type - The notifier type identifier
     * @returns A new notifier instance
     * @throws Error if the type is not registered
     */
    create(type: string): INotifier;

    /**
     * Get all registered notifier types.
     * @returns Array of registered type identifiers
     */
    getTypes(): string[];

    /**
     * Check if a notifier type is registered.
     * @param type - The notifier type identifier
     * @returns true if the type is registered
     */
    has(type: string): boolean;
}

/**
 * Configuration options for notifier management.
 */
export interface NotifierManagerConfig {
    /**
     * Default notifier type to use.
     */
    defaultType?: string;

    /**
     * Fallback notifier types in order of preference.
     */
    fallbackTypes?: string[];

    /**
     * Whether to auto-initialize notifiers on creation.
     * @default true
     */
    autoInitialize?: boolean;
}

/**
 * Event payload for notifier state changes.
 */
export interface NotifierStateEvent {
    /**
     * The notifier type that changed state.
     */
    notifierType: string;

    /**
     * The new state of the notifier.
     */
    state: 'initializing' | 'ready' | 'error' | 'disposed';

    /**
     * Error information if state is 'error'.
     */
    error?: Error;

    /**
     * Timestamp of the state change.
     */
    timestamp: number;
}

/**
 * Callback for notifier state changes.
 */
export type NotifierStateCallback = (event: NotifierStateEvent) => void | Promise<void>;
