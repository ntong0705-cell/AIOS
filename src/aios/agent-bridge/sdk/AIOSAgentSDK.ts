import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type { Receipt, Mail } from '../../kernel/courier';
import type { ISession } from '../../protocol/core';
import type { SendOptions, SendResult } from '../types';
import { FileSystemNotifier, WebSocketClientNotifier } from '../notifiers';
import type { NotificationEvent } from '../types';
import {
    AIOSAgentTimeoutError,
    AIOSAgentNetworkError,
    AIOSAgentProcessingError,
    AIOSAgentInitializationError
} from '../errors';

/**
 * Configuration options for AIOSAgentSDK
 */
export interface SDKConfig {
    /** Root directory for the AIOS bus file system */
    busRoot?: string;
    /** Default timeout for operations in milliseconds */
    timeout?: number;
    /** Type of notifier to use */
    notifierType?: 'filesystem' | 'websocket' | 'auto';
    /** WebSocket URL for websocket notifier (default: ws://localhost:8080) */
    websocketUrl?: string;
    /** Enable debug logging */
    debug?: boolean;
}

/**
 * Main SDK class for AIOS Agent Bridge
 * Provides high-level interface for sending messages and receiving receipts
 */
export class AIOSAgentSDK {
    private config: Required<SDKConfig>;
    private notifier: FileSystemNotifier | WebSocketClientNotifier;
    private isWebSocketAvailable: boolean;

    constructor(config: SDKConfig = {}) {
        this.config = {
            busRoot: config.busRoot || 'aios_bus',
            timeout: config.timeout || 60000,
            notifierType: config.notifierType || 'auto',
            websocketUrl: config.websocketUrl || 'ws://localhost:8080',
            debug: config.debug || false
        };

        this.ensureDirectoryStructure();
        this.isWebSocketAvailable = this.detectWebSocket();
        this.notifier = this.createNotifier();
    }

    /**
     * Detect if WebSocket is available (daemon is running)
     */
    private detectWebSocket(): boolean {
        try {
            // Check if 'ws' is available
            require('ws');
            // For now, we assume WebSocket is available if the library is present
            // In a real implementation, you might want to try connecting
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Create the appropriate notifier based on configuration
     */
    private createNotifier(): FileSystemNotifier | WebSocketClientNotifier {
        const notifierType = this.config.notifierType;

        // Determine which notifier to use
        if (notifierType === 'websocket') {
            if (!this.isWebSocketAvailable) {
                throw new Error('WebSocket notifier requested but WebSocket is not available');
            }
            const notifier = new WebSocketClientNotifier();
            notifier.initialize({ url: this.config.websocketUrl });
            return notifier;
        }

        if (notifierType === 'auto' && this.isWebSocketAvailable) {
            // Try WebSocket first, fallback to filesystem on failure
            try {
                const notifier = new WebSocketClientNotifier();
                notifier.initialize({ url: this.config.websocketUrl });
                return notifier;
            } catch (error) {
                this.log('WebSocket initialization failed, falling back to filesystem:', error);
            }
        }

        // Default to filesystem
        const notifier = new FileSystemNotifier(path.join(this.config.busRoot, 'callbacks'));
        notifier.initialize({ callbacksDir: path.join(this.config.busRoot, 'callbacks') });
        return notifier;
    }

    private log(...args: unknown[]): void {
        if (this.config.debug) {
            console.log('[AIOSAgentSDK]', ...args);
        }
    }

    private ensureDirectoryStructure(): void {
        const dirs = [
            this.config.busRoot,
            path.join(this.config.busRoot, 'inbox'),
            path.join(this.config.busRoot, 'processing'),
            path.join(this.config.busRoot, 'outbox'),
            path.join(this.config.busRoot, 'sessions'),
            path.join(this.config.busRoot, 'logs')
        ];

        for (const dir of dirs) {
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
        }
    }

    /**
     * Send a message to AIOS
     * @throws {AIOSAgentTimeoutError} When waiting for receipt times out
     * @throws {AIOSAgentNetworkError} When there's a network connectivity issue
     * @throws {AIOSAgentProcessingError} When AIOS fails to process the message
     */
    async send(message: string, options: SendOptions = {}): Promise<SendResult> {
        const mailId = uuidv4();
        const sessionId = options.sessionId || `sess_${uuidv4().slice(0, 8)}`;
        const timestamp = Date.now();

        this.log('Sending message:', { mailId, sessionId, message: message.slice(0, 100) });

        // 1. Write mail to inbox
        const mail: Mail = {
            id: mailId,
            sessionId,
            message,
            timestamp
        };

        try {
            await this.writeMail(mail);
        } catch (error) {
            // Network/IO error during write
            throw new AIOSAgentNetworkError(
                `Failed to write mail to inbox: ${error instanceof Error ? error.message : String(error)}`,
                error instanceof Error ? error : undefined
            );
        }

        // Report queued status
        if (options.onProgress) {
            options.onProgress('queued');
        }

        // 2. If not waiting, return immediately
        const shouldWait = options.waitForCompletion ?? options.sync ?? false;
        if (!shouldWait) {
            return {
                mailId,
                sessionId,
                timestamp,
                status: 'queued'
            };
        }

        // 3. Wait for completion
        try {
            if (options.onProgress) {
                options.onProgress('processing');
            }

            const receipt = await this.waitForReceipt(mailId, options.timeout);

            if (options.onProgress) {
                options.onProgress(receipt.success ? 'completed' : 'failed');
            }

            // Check if AIOS processing failed
            if (!receipt.success) {
                throw new AIOSAgentProcessingError(
                    `AIOS failed to process message: ${receipt.error || 'Unknown error'}`,
                    mailId,
                    receipt.error
                );
            }

            return {
                mailId,
                sessionId,
                timestamp,
                receipt,
                status: 'completed'
            };
        } catch (error) {
            if (options.onProgress) {
                options.onProgress('failed');
            }

            // Re-throw if already an AIOSAgentError
            if (error instanceof AIOSAgentTimeoutError ||
                error instanceof AIOSAgentNetworkError ||
                error instanceof AIOSAgentProcessingError) {
                throw error;
            }

            // Wrap unknown errors
            throw new AIOSAgentNetworkError(
                `Unexpected error during send: ${error instanceof Error ? error.message : String(error)}`,
                error instanceof Error ? error : undefined
            );
        }
    }

    /**
     * Write mail to inbox directory
     */
    private async writeMail(mail: Mail): Promise<void> {
        const inboxPath = path.join(this.config.busRoot, 'inbox', `${mail.id}.mail`);

        return new Promise((resolve, reject) => {
            try {
                fs.writeFileSync(inboxPath, JSON.stringify(mail, null, 2));
                this.log('Mail written to:', inboxPath);
                resolve();
            } catch (e) {
                reject(e instanceof Error ? e : new Error(String(e)));
            }
        });
    }

    /**
     * Wait for a receipt to be generated for a mail
     */
    async waitForReceipt(mailId: string, timeout?: number): Promise<Receipt> {
        const waitTime = timeout || this.config.timeout;
        const startTime = Date.now();

        this.log('Waiting for receipt:', { mailId, timeout: waitTime });

        return new Promise((resolve, reject) => {
            let unsub: (() => void) | null = null;
            let receiptWatcher: fs.FSWatcher | null = null;
            let checkInterval: NodeJS.Timeout | null = null;
            let isResolved = false;

            const cleanup = () => {
                if (unsub) {
                    unsub();
                    unsub = null;
                }
                if (receiptWatcher) {
                    receiptWatcher.close();
                    receiptWatcher = null;
                }
                if (checkInterval) {
                    clearInterval(checkInterval);
                    checkInterval = null;
                }
            };

            const timeoutId = setTimeout(() => {
                isResolved = true;
                cleanup();
                reject(new AIOSAgentTimeoutError(
                    `Timeout waiting for receipt after ${waitTime}ms`,
                    mailId,
                    waitTime
                ));
            }, waitTime);

            const handleReceipt = (receipt: Receipt) => {
                if (isResolved) return;
                isResolved = true;
                clearTimeout(timeoutId);
                cleanup();
                this.log('Receipt received:', { mailId, duration: Date.now() - startTime });
                resolve(receipt);
            };

            // Try to subscribe via notifier (for .notify files)
            try {
                const notifierUnsub = this.notifier.subscribe(
                    mailId,
                    (event: NotificationEvent) => {
                        if (event.receipt) {
                            handleReceipt(event.receipt);
                        }
                    }
                );
                unsub = typeof notifierUnsub === 'function' ? notifierUnsub : () => notifierUnsub.unsubscribe();
            } catch (error) {
                this.log('Notifier subscription failed, falling back to receipt file watching:', error);
            }

            // Also watch for receipt file directly (fallback for backward compatibility)
            const outboxDir = path.join(this.config.busRoot, 'outbox');
            const receiptPath = path.join(outboxDir, `${mailId}.receipt`);

            // Check if receipt already exists
            if (fs.existsSync(receiptPath)) {
                try {
                    const content = fs.readFileSync(receiptPath, 'utf-8');
                    const receipt: Receipt = JSON.parse(content);
                    handleReceipt(receipt);
                    return;
                } catch (e) {
                    // Continue to watch if read fails
                }
            }

            // Set up file watcher for receipt
            try {
                if (!fs.existsSync(outboxDir)) {
                    fs.mkdirSync(outboxDir, { recursive: true });
                }

                receiptWatcher = fs.watch(outboxDir, (eventType, filename) => {
                    if (isResolved) return;

                    if (filename === `${mailId}.receipt`) {
                        try {
                            const content = fs.readFileSync(receiptPath, 'utf-8');
                            const receipt: Receipt = JSON.parse(content);
                            handleReceipt(receipt);
                        } catch (e) {
                            // Ignore read errors
                        }
                    }
                });

                // Fallback: poll every 500ms in case watch misses events
                checkInterval = setInterval(() => {
                    if (isResolved) return;

                    if (fs.existsSync(receiptPath)) {
                        try {
                            const content = fs.readFileSync(receiptPath, 'utf-8');
                            const receipt: Receipt = JSON.parse(content);
                            handleReceipt(receipt);
                        } catch (e) {
                            // Ignore read errors during polling
                        }
                    }
                }, 500);
            } catch (e) {
                this.log('Error setting up receipt watcher:', e);
            }
        });
    }

    /**
     * Get session information by ID
     */
    async getSession(sessionId: string): Promise<ISession | undefined> {
        const sessionPath = path.join(this.config.busRoot, 'sessions', `${sessionId}.json`);

        try {
            if (!fs.existsSync(sessionPath)) {
                return undefined;
            }

            const content = fs.readFileSync(sessionPath, 'utf-8');
            return JSON.parse(content) as ISession;
        } catch (e) {
            this.log('Error reading session:', e);
            return undefined;
        }
    }

    /**
     * Stream session updates as an async generator
     * Yields receipts as they are generated for the session
     */
    async *streamSession(sessionId: string): AsyncGenerator<Receipt> {
        const outboxDir = path.join(this.config.busRoot, 'outbox');
        const seenMailIds = new Set<string>();

        this.log('Starting session stream:', sessionId);

        // Get initial list of receipts for this session
        const getSessionReceipts = (): Receipt[] => {
            try {
                const files = fs.readdirSync(outboxDir).filter(f => f.endsWith('.receipt'));
                const receipts: Receipt[] = [];

                for (const file of files) {
                    try {
                        const content = fs.readFileSync(path.join(outboxDir, file), 'utf-8');
                        const receipt: Receipt = JSON.parse(content);
                        if (receipt.sessionId === sessionId && !seenMailIds.has(receipt.mailId)) {
                            receipts.push(receipt);
                        }
                    } catch (e) {
                        // Skip invalid receipts
                    }
                }

                return receipts;
            } catch (e) {
                return [];
            }
        };

        // Yield existing receipts first
        const existingReceipts = getSessionReceipts();
        for (const receipt of existingReceipts) {
            seenMailIds.add(receipt.mailId);
            yield receipt;
        }

        // Set up watcher for new receipts
        let watcher: fs.FSWatcher | null = null;
        let checkInterval: NodeJS.Timeout | null = null;
        const pendingReceipts: Receipt[] = [];
        let resolveNext: ((receipt: Receipt) => void) | null = null;

        const cleanup = () => {
            if (watcher) {
                watcher.close();
                watcher = null;
            }
            if (checkInterval) {
                clearInterval(checkInterval);
                checkInterval = null;
            }
        };

        try {
            watcher = fs.watch(outboxDir, (eventType, filename) => {
                if (!filename || !filename.endsWith('.receipt')) return;

                try {
                    const content = fs.readFileSync(path.join(outboxDir, filename), 'utf-8');
                    const receipt: Receipt = JSON.parse(content);

                    if (receipt.sessionId === sessionId && !seenMailIds.has(receipt.mailId)) {
                        seenMailIds.add(receipt.mailId);

                        if (resolveNext) {
                            resolveNext(receipt);
                            resolveNext = null;
                        } else {
                            pendingReceipts.push(receipt);
                        }
                    }
                } catch (e) {
                    // Ignore errors
                }
            });

            // Fallback polling
            checkInterval = setInterval(() => {
                const receipts = getSessionReceipts();
                for (const receipt of receipts) {
                    seenMailIds.add(receipt.mailId);

                    if (resolveNext) {
                        resolveNext(receipt);
                        resolveNext = null;
                    } else {
                        pendingReceipts.push(receipt);
                    }
                }
            }, 500);

            // Yield receipts as they arrive
            while (true) {
                if (pendingReceipts.length > 0) {
                    yield pendingReceipts.shift()!;
                } else {
                    const receipt = await new Promise<Receipt>((resolve) => {
                        resolveNext = resolve;
                    });
                    yield receipt;
                }
            }
        } finally {
            cleanup();
        }
    }

    /**
     * Dispose of resources
     */
    dispose(): void {
        this.notifier.dispose();
    }

    /**
     * Check the health status of the AIOS Agent Bridge SDK.
     * Returns information about daemon status, notifier readiness, and WebSocket connection state.
     */
    async healthCheck(): Promise<{
        daemonRunning: boolean;
        notifierReady: boolean;
        websocketConnected?: boolean;
        outboxWritable: boolean;
        config: SDKConfig;
    }> {
        // Check if outbox directory is writable
        const outboxPath = path.join(this.config.busRoot, 'outbox');
        let outboxWritable = false;
        try {
            const testFile = path.join(outboxPath, `.health-check-${Date.now()}`);
            fs.writeFileSync(testFile, '');
            fs.unlinkSync(testFile);
            outboxWritable = true;
        } catch {
            outboxWritable = false;
        }

        // Check if notifier is initialized
        const notifierReady = this.notifier !== null;

        // Check WebSocket connection status
        let websocketConnected: boolean | undefined;
        if (this.notifier instanceof WebSocketClientNotifier) {
            // WebSocketClientNotifier doesn't expose connection state directly
            // We infer it from the notifier being initialized
            websocketConnected = this.isWebSocketAvailable;
        }

        // Check if daemon is likely running (based on WebSocket availability or file system activity)
        const daemonRunning = this.isWebSocketAvailable || outboxWritable;

        return {
            daemonRunning,
            notifierReady,
            websocketConnected,
            outboxWritable,
            config: { ...this.config }
        };
    }

    /**
     * Symbol.asyncDispose support for automatic resource cleanup
     * @example
     * ```typescript
     * await using sdk = new AIOSAgentSDK({ ... });
     * // sdk will be automatically disposed when out of scope
     * ```
     */
    async [Symbol.asyncDispose](): Promise<void> {
        this.dispose();
    }
}

export default AIOSAgentSDK;
