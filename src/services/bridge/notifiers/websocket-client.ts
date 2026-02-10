import WebSocket from 'ws';
import type { Receipt } from '@/services/kernel/courier';
import type { NotificationEvent, NotificationType } from '../types';
import type { INotifier } from './base';

/**
 * WebSocketClientNotifier - A client-side notifier that connects to a WebSocket server.
 *
 * This notifier is used by the SDK to receive real-time notifications from the AIOS daemon.
 * It connects to a WebSocket server and subscribes to specific mailIds or sessionIds.
 *
 * Connection URL: `ws://localhost:PORT?mailId=xxx&sessionId=yyy`
 *
 * Protocol:
 * - Client automatically subscribes to mailId via query params on connection
 * - Server sends notifications: { type: 'receipt_ready', receipt: {...} }
 * - Ping/pong for keepalive
 */
export class WebSocketClientNotifier implements INotifier {
    readonly type = 'websocket-client';

    private ws: WebSocket | null = null;
    private callbacks: Map<string, Set<(event: NotificationEvent) => void>> = new Map();
    private url: string = '';
    private initialized = false;
    private reconnectAttempts = 0;
    private readonly maxReconnectAttempts = 5;
    private reconnectTimeout: NodeJS.Timeout | null = null;
    private pendingSubscriptions: Set<string> = new Set();
    private debug: boolean = false;

    /**
     * Initialize the WebSocket client connection.
     */
    async initialize(config: Record<string, unknown>): Promise<void> {
        this.url = (config.url as string) || 'ws://localhost:8080';
        this.debug = (config.debug as boolean) || false;
        this.reconnectAttempts = 0;
        this.initialized = true;
    }

    /**
     * Check if this notifier is supported in the current environment.
     * WebSocket client notifier requires Node.js and the 'ws' library.
     */
    isSupported(): boolean {
        try {
            // Check if we're in Node.js
            if (typeof process === 'undefined' || process.versions?.node === undefined) {
                return false;
            }
            // Synchronous feature detection — require() is intentional
            // since dynamic import() is async and can't be used here.
            require('ws');
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Connect to the WebSocket server for a specific mailId.
     * This is used internally by subscribe().
     */
    private connect(mailId: string): void {
        this.ensureInitialized();

        if (this.ws?.readyState === WebSocket.OPEN) {
            // Already connected, just subscribe to this mailId
            this.subscribeToMailId(mailId);
            return;
        }

        // Store as pending subscription
        this.pendingSubscriptions.add(mailId);

        if (this.ws?.readyState === WebSocket.CONNECTING) {
            // Connection in progress, subscription will be handled on open
            return;
        }

        // Create new connection
        const wsUrl = `${this.url}?mailId=${encodeURIComponent(mailId)}`;

        try {
            this.ws = new WebSocket(wsUrl);

            this.ws.on('open', () => {
                this.reconnectAttempts = 0;
                this.handleOpen();
            });

            this.ws.on('message', (data: Buffer) => {
                this.handleMessage(data);
            });

            this.ws.on('close', () => {
                this.handleClose();
            });

            this.ws.on('error', (error) => {
                this.handleError(error);
            });
        } catch (error) {
            console.error('[WebSocketClientNotifier] Failed to connect:', error);
            this.scheduleReconnect();
        }
    }

    /**
     * Subscribe to notifications for a specific mailId.
     * Returns an unsubscribe function.
     */
    subscribe(mailId: string, callback: (event: NotificationEvent) => void): () => void {
        this.ensureInitialized();

        // Register the callback
        if (!this.callbacks.has(mailId)) {
            this.callbacks.set(mailId, new Set());
        }
        this.callbacks.get(mailId)!.add(callback);

        // Connect if not already connected
        this.connect(mailId);

        // Return unsubscribe function
        return () => {
            this.unsubscribe(mailId, callback);
        };
    }

    /**
     * Wait for a notification for a specific mailId.
     * Returns a promise that resolves when the notification is received.
     */
    async waitForNotification(mailId: string, timeoutMs: number = 60000): Promise<NotificationEvent> {
        this.ensureInitialized();

        return new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
                this.unsubscribe(mailId, callback);
                reject(new Error(`Timeout waiting for notification for mail ${mailId}`));
            }, timeoutMs);

            const callback = (event: NotificationEvent) => {
                clearTimeout(timeoutMs);
                this.unsubscribe(mailId, callback);
                resolve(event);
            };

            this.subscribe(mailId, callback);
        });
    }

    /**
     * Send a notification (not applicable for client-side notifier).
     * This method is required by INotifier but should not be called on the client.
     */
    async notify(_mailId: string, _receipt: Receipt): Promise<void> {
        throw new Error('WebSocketClientNotifier cannot send notifications. Use this for receiving only.');
    }

    /**
     * Clean up resources and close the connection.
     */
    async dispose(): Promise<void> {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }

        this.callbacks.clear();
        this.pendingSubscriptions.clear();

        if (this.ws) {
            this.ws.terminate();
            this.ws = null;
        }

        this.initialized = false;
    }

    private ensureInitialized(): void {
        if (!this.initialized) {
            throw new Error('WebSocketClientNotifier not initialized. Call initialize() first.');
        }
    }

    private handleOpen(): void {
        // Subscribe to all pending subscriptions
        this.pendingSubscriptions.forEach(mailId => {
            this.subscribeToMailId(mailId);
        });
    }

    private handleMessage(data: Buffer): void {
        try {
            const message = JSON.parse(data.toString());

            if (message.type === 'receipt_ready' && message.mailId) {
                const event: NotificationEvent = {
                    type: message.type as NotificationType,
                    mailId: message.mailId,
                    sessionId: message.sessionId || '',
                    receipt: message.receipt,
                    timestamp: message.timestamp || Date.now()
                };

                // Notify all callbacks for this mailId
                const callbacks = this.callbacks.get(message.mailId);
                if (callbacks) {
                    callbacks.forEach(callback => {
                        try {
                            callback(event);
                        } catch (error) {
                            console.error(`[WebSocketClientNotifier] Callback error for ${message.mailId}:`, error);
                        }
                    });
                }

                // Also notify callbacks for the sessionId if present
                if (message.sessionId) {
                    const sessionCallbacks = this.callbacks.get(message.sessionId);
                    if (sessionCallbacks) {
                        sessionCallbacks.forEach(callback => {
                            try {
                                callback(event);
                            } catch (error) {
                                console.error(`[WebSocketClientNotifier] Callback error for session ${message.sessionId}:`, error);
                            }
                        });
                    }
                }
            }
        } catch (error) {
            console.error('[WebSocketClientNotifier] Failed to parse message:', error);
        }
    }

    private handleClose(): void {
        // Attempt to reconnect if we still have active subscriptions
        if (this.callbacks.size > 0 && this.reconnectAttempts < this.maxReconnectAttempts) {
            this.scheduleReconnect();
        }
    }

    private handleError(error: Error): void {
        // Only show detailed errors in debug mode
        if (this.debug) {
            console.error('[WebSocketClientNotifier] WebSocket error:', error);
        } else {
            console.log('[WebSocketClientNotifier] WebSocket connection failed, falling back to filesystem polling');
        }
    }

    private scheduleReconnect(): void {
        if (this.reconnectTimeout) {
            return;
        }

        this.reconnectAttempts++;
        const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);

        this.reconnectTimeout = setTimeout(() => {
            this.reconnectTimeout = null;

            // Reconnect for each active subscription
            const mailIds = Array.from(this.callbacks.keys());
            if (mailIds.length > 0) {
                this.connect(mailIds[0]);
            }
        }, delay);
    }

    private subscribeToMailId(mailId: string): void {
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'subscribe', mailId }));
        }
    }

    private unsubscribe(mailId: string, callback: (event: NotificationEvent) => void): void {
        const callbacks = this.callbacks.get(mailId);
        if (callbacks) {
            callbacks.delete(callback);

            if (callbacks.size === 0) {
                this.callbacks.delete(mailId);

                // Unsubscribe from server
                if (this.ws?.readyState === WebSocket.OPEN) {
                    this.ws.send(JSON.stringify({ type: 'unsubscribe', mailId }));
                }

                // Remove from pending subscriptions
                this.pendingSubscriptions.delete(mailId);

                // Close connection if no more subscriptions
                if (this.callbacks.size === 0 && this.ws) {
                    this.ws.close();
                    this.ws = null;
                }
            }
        }
    }
}
