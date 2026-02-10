import { Courier, Receipt, CourierHooks } from '@/services/kernel/courier';
import type { INotifier } from './notifiers/base';

/**
 * Configuration options for EnhancedCourier
 */
export interface EnhancedCourierConfig {
    /** Root directory for the AIOS bus file system */
    busRoot: string;
    /** Agent configuration passed to TMLAgent */
    agentConfig?: Record<string, unknown>;
    /** Notifiers to register for notification delivery */
    notifiers?: INotifier[];
    /** Default timeout for mail processing in milliseconds */
    defaultTimeoutMs?: number;
}

/**
 * EnhancedCourier - An extended Courier class with integrated notification support.
 *
 * This class extends the base Courier to add notification capabilities through
 * the INotifier interface. It uses Courier hooks to trigger notifications at
 * key lifecycle events (receipt ready, errors).
 *
 * Features:
 * - Multiple notifier support (filesystem, WebSocket, HTTP callback)
 * - Graceful error handling - one notifier failure doesn't affect others
 * - Automatic notifier initialization and cleanup
 * - Graceful shutdown with SIGINT/SIGTERM handling
 *
 * Usage:
 * ```typescript
 * const courier = new EnhancedCourier({
 *   busRoot: 'aios_bus',
 *   notifiers: [
 *     new FileSystemNotifier(),
 *     new WebSocketNotifier(),
 *     new HTTPCallbackNotifier()
 *   ]
 * });
 *
 * await courier.initialize();
 * await courier.processAllPending();
 * ```
 */
export class EnhancedCourier extends Courier {
    private notifiers: Map<string, INotifier> = new Map();
    private config: EnhancedCourierConfig;
    private isShuttingDown = false;
    private shutdownCallbacks: (() => Promise<void>)[] = [];

    constructor(config: EnhancedCourierConfig) {
        super(config.busRoot, config.agentConfig);
        this.config = config;

        // Register notifiers that are supported in this environment
        config.notifiers?.forEach(notifier => this.registerNotifier(notifier));

        // Set up hooks for notification triggers
        this.setupNotificationHooks();

        // Set up graceful shutdown handlers
        this.setupShutdownHandlers();
    }

    /**
     * Initialize all registered notifiers.
     * Must be called before processing mails.
     */
    async initialize(): Promise<void> {
        const initPromises: Promise<void>[] = [];

        Array.from(this.notifiers.entries()).forEach(([type, notifier]) => {
            initPromises.push(
                this.initializeNotifier(type, notifier)
            );
        });

        await Promise.all(initPromises);
    }

    /**
     * Register a notifier for notification delivery.
     * Only registers if the notifier is supported in the current environment.
     */
    registerNotifier(notifier: INotifier): void {
        if (notifier.isSupported()) {
            this.notifiers.set(notifier.type, notifier);
        } else {
            console.log(`[EnhancedCourier] Notifier '${notifier.type}' is not supported in this environment, skipping.`);
        }
    }

    /**
     * Unregister a notifier by type.
     * Disposes of the notifier before removing it.
     */
    async unregisterNotifier(type: string): Promise<void> {
        const notifier = this.notifiers.get(type);
        if (notifier) {
            try {
                await notifier.dispose();
            } catch (error) {
                console.error(`[EnhancedCourier] Error disposing notifier '${type}':`, error);
            }
            this.notifiers.delete(type);
        }
    }

    /**
     * Get all registered notifier types.
     */
    getRegisteredNotifierTypes(): string[] {
        return Array.from(this.notifiers.keys());
    }

    /**
     * Check if a notifier type is registered.
     */
    hasNotifier(type: string): boolean {
        return this.notifiers.has(type);
    }

    /**
     * Add a callback to be called during graceful shutdown.
     */
    onShutdown(callback: () => Promise<void>): void {
        this.shutdownCallbacks.push(callback);
    }

    /**
     * Gracefully shut down the courier and all notifiers.
     */
    async shutdown(): Promise<void> {
        if (this.isShuttingDown) {
            return;
        }

        this.isShuttingDown = true;
        console.log('[EnhancedCourier] Starting graceful shutdown...');

        // Run shutdown callbacks
        for (const callback of this.shutdownCallbacks) {
            try {
                await callback();
            } catch (error) {
                console.error('[EnhancedCourier] Shutdown callback error:', error);
            }
        }

        // Dispose all notifiers
        const disposePromises: Promise<void>[] = [];
        Array.from(this.notifiers.entries()).forEach(([type, notifier]) => {
            disposePromises.push(
                this.disposeNotifier(type, notifier)
            );
        });

        await Promise.all(disposePromises);

        console.log('[EnhancedCourier] Shutdown complete.');
    }

    /**
     * Check if the courier is in shutdown mode.
     */
    isShutdown(): boolean {
        return this.isShuttingDown;
    }

    /**
     * Set up hooks to trigger notifications at key lifecycle events.
     */
    private setupNotificationHooks(): void {
        const hooks: CourierHooks = {
            onProcessingStart: async (mailId: string, sessionId: string) => {
                // Optional: Notify processing start
                // Currently not notifying on start to reduce noise
            },

            onReceiptReady: async (mailId: string, receipt: Receipt) => {
                // Notify all registered notifiers
                await this.notifyAll(mailId, receipt);
            },

            onError: async (mailId: string, error: Error) => {
                // Optional: Notify errors through a separate channel
                // Errors are already captured in the receipt which triggers onReceiptReady
                console.error(`[EnhancedCourier] Error processing mail ${mailId}:`, error.message);
            }
        };

        this.registerHook(hooks);
    }

    /**
     * Set up graceful shutdown handlers for SIGINT and SIGTERM.
     */
    private setupShutdownHandlers(): void {
        const handleShutdown = async (signal: string) => {
            console.log(`\n[EnhancedCourier] Received ${signal}`);
            await this.shutdown();
            process.exit(0);
        };

        process.on('SIGINT', () => handleShutdown('SIGINT'));
        process.on('SIGTERM', () => handleShutdown('SIGTERM'));

        // Handle uncaught exceptions
        process.on('uncaughtException', async (error) => {
            console.error('[EnhancedCourier] Uncaught exception:', error);
            await this.shutdown();
            process.exit(1);
        });

        // Handle unhandled promise rejections
        process.on('unhandledRejection', async (reason) => {
            console.error('[EnhancedCourier] Unhandled rejection:', reason);
            await this.shutdown();
            process.exit(1);
        });
    }

    /**
     * Initialize a single notifier with appropriate configuration.
     */
    private async initializeNotifier(type: string, notifier: INotifier): Promise<void> {
        try {
            const config: Record<string, unknown> = {
                busRoot: this.config.busRoot
            };

            // Add type-specific configuration
            switch (type) {
                case 'filesystem':
                    config.callbacksDir = `${this.config.busRoot}/callbacks`;
                    break;
                case 'websocket':
                    config.port = 0; // Random available port
                    config.host = 'localhost';
                    break;
                case 'http-callback':
                    config.maxRetries = 3;
                    config.retryDelayMs = 1000;
                    config.timeoutMs = 30000;
                    break;
            }

            await notifier.initialize(config);
            console.log(`[EnhancedCourier] Notifier '${type}' initialized successfully.`);
        } catch (error) {
            console.error(`[EnhancedCourier] Failed to initialize notifier '${type}':`, error);
            // Remove failed notifier
            this.notifiers.delete(type);
        }
    }

    /**
     * Notify all registered notifiers about a receipt.
     * Each notifier failure is isolated and doesn't affect others.
     */
    private async notifyAll(mailId: string, receipt: Receipt): Promise<void> {
        const notifyPromises: Promise<void>[] = [];

        Array.from(this.notifiers.entries()).forEach(([type, notifier]) => {
            notifyPromises.push(
                this.notifyWithErrorHandling(type, notifier, mailId, receipt)
            );
        });

        await Promise.all(notifyPromises);
    }

    /**
     * Notify a single notifier with error handling.
     */
    private async notifyWithErrorHandling(
        type: string,
        notifier: INotifier,
        mailId: string,
        receipt: Receipt
    ): Promise<void> {
        try {
            await notifier.notify(mailId, receipt);
        } catch (error) {
            console.error(`[EnhancedCourier] Notifier '${type}' failed to notify for mail ${mailId}:`, error);
            // Continue with other notifiers - don't let one failure break others
        }
    }

    /**
     * Dispose of a single notifier with error handling.
     */
    private async disposeNotifier(type: string, notifier: INotifier): Promise<void> {
        try {
            await notifier.dispose();
            console.log(`[EnhancedCourier] Notifier '${type}' disposed.`);
        } catch (error) {
            console.error(`[EnhancedCourier] Error disposing notifier '${type}':`, error);
        }
    }
}

export default EnhancedCourier;
