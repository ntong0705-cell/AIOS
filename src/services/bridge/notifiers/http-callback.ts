import type { Receipt } from '@/services/kernel/courier';
import type { NotificationEvent, NotificationType } from '../types';
import type { INotifier } from './base';

/**
 * Callback registration info
 */
interface CallbackInfo {
    url: string;
    mailId: string;
    sessionId?: string;
    headers?: Record<string, string>;
    registeredAt: number;
    retryCount: number;
}

/**
 * HTTP callback response
 */
interface CallbackResponse {
    success: boolean;
    statusCode?: number;
    error?: string;
}

/**
 * HTTPCallbackNotifier - A notifier that sends HTTP POST requests to registered callback URLs.
 *
 * This notifier allows clients to register a callback URL that will be called
 * when a mail processing is complete. The notifier sends a POST request with
 * the receipt data in the body.
 *
 * Features:
 * - Register callback URLs for specific mailIds
 * - Automatic retry with exponential backoff
 * - Automatic cleanup of successfully notified callbacks
 * - Support for custom headers
 *
 * Usage:
 * ```typescript
 * await notifier.registerCallback(mailId, 'https://example.com/callback', {
 *   headers: { 'Authorization': 'Bearer token' }
 * });
 * ```
 */
export class HTTPCallbackNotifier implements INotifier {
    readonly type = 'http-callback';

    private callbacks: Map<string, CallbackInfo> = new Map();
    private initialized = false;
    private fetchImpl: typeof fetch;

    // Retry configuration
    private maxRetries = 3;
    private retryDelayMs = 1000;
    private timeoutMs = 30000;

    constructor() {
        // Use global fetch or node-fetch
        this.fetchImpl = fetch;
    }

    /**
     * Initialize the HTTP callback notifier.
     */
    async initialize(config: Record<string, unknown>): Promise<void> {
        if (config.maxRetries !== undefined) {
            this.maxRetries = config.maxRetries as number;
        }
        if (config.retryDelayMs !== undefined) {
            this.retryDelayMs = config.retryDelayMs as number;
        }
        if (config.timeoutMs !== undefined) {
            this.timeoutMs = config.timeoutMs as number;
        }
        if (config.fetch) {
            this.fetchImpl = config.fetch as typeof fetch;
        }

        this.initialized = true;
    }

    /**
     * Check if this notifier is supported in the current environment.
     * HTTP callback notifier is supported anywhere fetch is available.
     */
    isSupported(): boolean {
        return typeof fetch !== 'undefined';
    }

    /**
     * Register a callback URL for a specific mailId.
     * When the mail is processed, a POST request will be sent to this URL.
     *
     * @param mailId - The mail ID to watch
     * @param url - The callback URL to POST to
     * @param options - Optional configuration
     * @returns true if registered, false if already exists
     */
    registerCallback(
        mailId: string,
        url: string,
        options?: {
            sessionId?: string;
            headers?: Record<string, string>;
        }
    ): boolean {
        this.ensureInitialized();

        if (this.callbacks.has(mailId)) {
            return false;
        }

        const callbackInfo: CallbackInfo = {
            url,
            mailId,
            sessionId: options?.sessionId,
            headers: options?.headers,
            registeredAt: Date.now(),
            retryCount: 0
        };

        this.callbacks.set(mailId, callbackInfo);
        return true;
    }

    /**
     * Unregister a callback for a specific mailId.
     *
     * @param mailId - The mail ID to unregister
     * @returns true if unregistered, false if not found
     */
    unregisterCallback(mailId: string): boolean {
        this.ensureInitialized();
        return this.callbacks.delete(mailId);
    }

    /**
     * Check if a callback is registered for a mailId.
     */
    hasCallback(mailId: string): boolean {
        return this.callbacks.has(mailId);
    }

    /**
     * Get the number of registered callbacks.
     */
    getCallbackCount(): number {
        return this.callbacks.size;
    }

    /**
     * Get all registered callbacks (for debugging/monitoring).
     */
    getCallbacks(): Map<string, CallbackInfo> {
        return new Map(this.callbacks);
    }

    /**
     * Send a notification by POSTing to the registered callback URL.
     * Automatically retries on failure and cleans up on success.
     */
    async notify(mailId: string, receipt: Receipt): Promise<void> {
        this.ensureInitialized();

        const callback = this.callbacks.get(mailId);
        if (!callback) {
            // No callback registered for this mailId
            return;
        }

        const event: NotificationEvent = {
            type: 'receipt_ready',
            mailId,
            sessionId: receipt.sessionId,
            receipt,
            timestamp: Date.now()
        };

        const result = await this.sendCallback(callback, event);

        if (result.success) {
            // Success - clean up the callback
            this.callbacks.delete(mailId);
        } else {
            // Failure - increment retry count
            callback.retryCount++;

            if (callback.retryCount >= this.maxRetries) {
                // Max retries reached - clean up and log
                console.error(
                    `[HTTPCallbackNotifier] Max retries (${this.maxRetries}) reached for mail ${mailId}. ` +
                    `Last error: ${result.error}`
                );
                this.callbacks.delete(mailId);
            } else {
                // Schedule retry with exponential backoff
                const delay = this.retryDelayMs * Math.pow(2, callback.retryCount - 1);
                console.log(
                    `[HTTPCallbackNotifier] Retry ${callback.retryCount}/${this.maxRetries} ` +
                    `for mail ${mailId} in ${delay}ms`
                );

                setTimeout(() => {
                    this.notify(mailId, receipt).catch(err => {
                        console.error(`[HTTPCallbackNotifier] Retry failed for ${mailId}:`, err);
                    });
                }, delay);
            }
        }
    }

    /**
     * Clean up all registered callbacks and resources.
     */
    async dispose(): Promise<void> {
        this.callbacks.clear();
        this.initialized = false;
    }

    private ensureInitialized(): void {
        if (!this.initialized) {
            throw new Error('HTTPCallbackNotifier not initialized. Call initialize() first.');
        }
    }

    private async sendCallback(
        callback: CallbackInfo,
        event: NotificationEvent
    ): Promise<CallbackResponse> {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

        try {
            const response = await this.fetchImpl(callback.url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-AIOS-Notification': 'receipt_ready',
                    ...callback.headers
                },
                body: JSON.stringify(event),
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            // Consider 2xx status codes as success
            const success = response.status >= 200 && response.status < 300;

            if (!success) {
                return {
                    success: false,
                    statusCode: response.status,
                    error: `HTTP ${response.status}: ${response.statusText}`
                };
            }

            return {
                success: true,
                statusCode: response.status
            };
        } catch (error) {
            clearTimeout(timeoutId);

            let errorMessage: string;

            if (error instanceof Error) {
                if (error.name === 'AbortError') {
                    errorMessage = 'Request timeout';
                } else {
                    errorMessage = error.message;
                }
            } else {
                errorMessage = String(error);
            }

            return {
                success: false,
                error: errorMessage
            };
        }
    }
}
