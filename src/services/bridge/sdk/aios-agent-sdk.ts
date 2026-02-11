import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type { Receipt, Mail } from '@/services/kernel/courier';
import type { ISession, StructuredReceipt } from '@/schemas/core';
import { isStructuredReceipt } from '@/schemas/core';
import type { SendOptions, SendResult } from '../types';
import { FileSystemNotifier, WebSocketClientNotifier } from '../notifiers';
import type { NotificationEvent } from '../types';
import {
    AIOSAgentTimeoutError,
    AIOSAgentNetworkError,
    AIOSAgentProcessingError,
    AIOSAgentInitializationError
} from '../errors';
import { ensureDaemon } from '../daemon-manager';
import { AIOSDevTools } from './devtools';
import { HealthMonitor, getHealthMonitor } from '../health';
import type { HealthCheckResult, HealthEvent, HealthEventHandler, HealthEventType } from '../health';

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
    public devtools: AIOSDevTools;
    public health: HealthMonitor;
    private startTime: number;
    private sessionCount = 0;
    private messageQueueSize = 0;

    constructor(config: SDKConfig = {}) {
        this.startTime = Date.now();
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
        this.devtools = new AIOSDevTools(this);

        // Initialize health monitoring
        this.health = getHealthMonitor({
            autoCheck: true,
            debug: this.config.debug,
            checkIntervalMs: 5000,
            abnormalThresholdMs: 1000,
        });

        // Register SDK components with health monitor
        this.initializeHealthMonitoring();
    }

    /**
     * Initialize health monitoring for SDK components
     */
    private initializeHealthMonitoring(): void {
        // Register the SDK itself as a component
        this.health.registerComponent('sdk', {
            name: 'sdk',
            status: 'healthy',
            operational: true,
            errorCount: 0,
            lastCheck: Date.now(),
        });

        // Register notifier component
        this.health.setNotifier(this.notifier);

        // Register file system component
        this.health.registerComponent('filesystem', {
            name: 'filesystem',
            status: 'healthy',
            operational: true,
            errorCount: 0,
            lastCheck: Date.now(),
        });

        // Register session manager component
        this.health.registerComponent('sessionManager', {
            name: 'sessionManager',
            status: 'healthy',
            operational: true,
            errorCount: 0,
            lastCheck: Date.now(),
        });

        // Register direct channel component
        this.health.registerComponent('directChannel', {
            name: 'directChannel',
            status: 'unknown',
            operational: false,
            errorCount: 0,
            lastCheck: Date.now(),
        });
    }

    /**
     * Detect if WebSocket is available (daemon is running)
     */
    private detectWebSocket(): boolean {
        try {
            // Synchronous feature detection in constructor — require() is intentional
            // since dynamic import() is async and can't be used here.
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
        const requestStartTime = Date.now();
        const shouldWait = options.waitForCompletion ?? options.sync ?? false;

        this.log('Sending message:', { mailId, sessionId, message: message.slice(0, 100) });

        // Track message queue size
        this.messageQueueSize++;
        this.health.updateMessageQueueSize(this.messageQueueSize);

        // Track session
        this.sessionCount++;
        this.health.updateSessionCount(this.sessionCount, this.sessionCount);

        // Ensure daemon is running before sending (auto-starts if needed).
        // For fire-and-forget, do this best-effort to avoid blocking callers.
        if (shouldWait) {
            try {
                await ensureDaemon(this.config.busRoot);
            } catch (error) {
                this.messageQueueSize--;
                this.health.updateMessageQueueSize(this.messageQueueSize);
                throw new AIOSAgentNetworkError(
                    `Daemon not available: ${error instanceof Error ? error.message : String(error)}`,
                    error instanceof Error ? error : undefined
                );
            }
        } else {
            ensureDaemon(this.config.busRoot).catch(error => {
                this.log('Daemon not available for fire-and-forget send:', error);
            });
        }

        // Fire-and-forget: try to auto-connect Direct Channel for devtools
        this.devtools.tryAutoConnect().catch(() => {});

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
            this.messageQueueSize--;
            this.health.updateMessageQueueSize(this.messageQueueSize);
            this.health.recordRequest(Date.now() - requestStartTime, false);
            this.health.recordMessageProcessed(false);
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
        if (!shouldWait) {
            this.messageQueueSize--;
            this.health.updateMessageQueueSize(this.messageQueueSize);
            this.health.recordRequest(Date.now() - requestStartTime, true);
            this.health.recordMessageProcessed(true);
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
            const latencyMs = Date.now() - requestStartTime;

            if (options.onProgress) {
                options.onProgress(receipt.success ? 'completed' : 'failed');
            }

            // Check if AIOS processing failed
            if (!receipt.success) {
                this.health.recordRequest(latencyMs, false);
                this.health.recordMessageProcessed(false);
                throw new AIOSAgentProcessingError(
                    `AIOS failed to process message: ${receipt.error || 'Unknown error'}`,
                    mailId,
                    receipt.error
                );
            }

            this.health.recordRequest(latencyMs, true);
            this.health.recordMessageProcessed(true);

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

            // Record failure metrics if not already recorded above
            if (!(error instanceof AIOSAgentProcessingError)) {
                this.health.recordRequest(Date.now() - requestStartTime, false);
                this.health.recordMessageProcessed(false);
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
        } finally {
            this.messageQueueSize--;
            this.health.updateMessageQueueSize(this.messageQueueSize);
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
                unsub = notifierUnsub;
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
    async dispose(): Promise<void> {
        this.devtools.dispose();
        await this.notifier.dispose();
        this.health.dispose();
    }

    /**
     * Parse a receipt and extract structured data in a type-safe manner.
     * Supports both new format (data field) and legacy format (Markdown-wrapped content).
     *
     * @param receipt - The receipt to parse
     * @returns The structured data with proper TypeScript type inference
     *
     * @example
     * ```typescript
     * const result = sdk.parseReceipt<{ status: string; items: string[] }>(receipt);
     * if (result.success) {
     *   console.log(result.data.items);
     * }
     * ```
     */
    parseReceipt<T = unknown>(receipt: Receipt | StructuredReceipt): {
        success: boolean;
        data?: T;
        error?: string;
        isLegacyFormat: boolean;
    } {
        // Check if it's a new format receipt with data field
        if (receipt.data !== undefined) {
            return {
                success: receipt.success,
                data: receipt.data as T,
                error: receipt.error,
                isLegacyFormat: false
            };
        }

        // Legacy format: try to parse content
        if (receipt.content) {
            // Try to extract JSON from Markdown code blocks
            const jsonMatch = receipt.content.match(/```(?:json)?\n?([\s\S]*?)```/);
            if (jsonMatch) {
                try {
                    const parsed = JSON.parse(jsonMatch[1].trim()) as T;
                    return {
                        success: receipt.success,
                        data: parsed,
                        error: receipt.error,
                        isLegacyFormat: true
                    };
                } catch (parseError) {
                    return {
                        success: false,
                        data: jsonMatch[1].trim() as unknown as T,
                        error: `Failed to parse JSON from Markdown: ${parseError instanceof Error ? parseError.message : String(parseError)}`,
                        isLegacyFormat: true
                    };
                }
            }

            // Try parsing the entire content as JSON
            try {
                const parsed = JSON.parse(receipt.content) as T;
                return {
                    success: receipt.success,
                    data: parsed,
                    error: receipt.error,
                    isLegacyFormat: true
                };
            } catch {
                // Not valid JSON, return as string
                return {
                    success: receipt.success,
                    data: receipt.content as unknown as T,
                    error: receipt.error,
                    isLegacyFormat: true
                };
            }
        }

        // No data or content available
        return {
            success: receipt.success,
            error: receipt.error || 'No data or content in receipt',
            isLegacyFormat: false
        };
    }

    /**
     * Type guard to check if a receipt is in the new structured format.
     */
    isStructuredReceipt(receipt: unknown): receipt is StructuredReceipt {
        return isStructuredReceipt(receipt);
    }

    /**
     * Check the health status of the AIOS Agent Bridge SDK.
     * Returns comprehensive health information with 10+ metrics including:
     * - SDK overall status
     * - Component health (Direct Channel, Session Manager, Cache, etc.)
     * - Connection pool statistics
     * - Performance metrics (latency, throughput, error rate)
     * - Memory usage statistics
     * - Session and message queue statistics
     * - Daemon and WebSocket connection status
     *
     * @returns Comprehensive health check result with 10+ metrics
     *
     * @example
     * ```typescript
     * const health = await sdk.healthCheck();
     * console.log('Status:', health.status);
     * console.log('Uptime:', health.uptime);
     * console.log('Components:', health.components);
     * console.log('Performance:', health.performance);
     * console.log('Memory:', health.memory);
     * ```
     */
    async healthCheck(): Promise<HealthCheckResult> {
        // Check if outbox directory is writable
        const outboxPath = path.join(this.config.busRoot, 'outbox');
        let outboxWritable = false;
        try {
            const testFile = path.join(outboxPath, `.health-check-${Date.now()}`);
            fs.writeFileSync(testFile, '');
            fs.unlinkSync(testFile);
            outboxWritable = true;
            this.health.updateComponent('filesystem', {
                status: 'healthy',
                operational: true,
                errorCount: 0,
            });
        } catch (error) {
            outboxWritable = false;
            this.health.updateComponent('filesystem', {
                status: 'unhealthy',
                operational: false,
                errorCount: 1,
                error: error instanceof Error ? error.message : String(error),
            });
        }

        // Update SDK component
        this.health.updateComponent('sdk', {
            status: outboxWritable ? 'healthy' : 'degraded',
            operational: outboxWritable,
            errorCount: outboxWritable ? 0 : 1,
            metrics: {
                busRoot: this.config.busRoot,
                notifierType: this.config.notifierType,
                uptime: Date.now() - this.startTime,
            },
        });

        // Update Direct Channel component status
        const directConnected = this.devtools.isDirectChannelConnected();
        this.health.updateComponent('directChannel', {
            status: directConnected ? 'healthy' : 'unhealthy',
            operational: directConnected,
            errorCount: directConnected ? 0 : 1,
            lastCheck: Date.now(),
        });

        // Get comprehensive health check from HealthMonitor
        const healthResult = await this.health.healthCheck();

        // Update with SDK-specific checks
        healthResult.outboxWritable = outboxWritable;
        healthResult.daemonRunning = this.isWebSocketAvailable || outboxWritable;
        healthResult.notifierReady = this.notifier !== null;

        // Check WebSocket connection status
        if (this.notifier instanceof WebSocketClientNotifier) {
            healthResult.websocketConnected = this.isWebSocketAvailable;
        }

        return healthResult;
    }

    /**
     * Get a simplified health status for quick checks.
     * Returns basic health information without detailed metrics.
     *
     * @returns Simplified health status
     */
    async quickHealthCheck(): Promise<{
        status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
        daemonRunning: boolean;
        notifierReady: boolean;
        websocketConnected?: boolean;
        outboxWritable: boolean;
        uptime: number;
    }> {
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

        const notifierReady = this.notifier !== null;
        let websocketConnected: boolean | undefined;
        if (this.notifier instanceof WebSocketClientNotifier) {
            websocketConnected = this.isWebSocketAvailable;
        }
        const daemonRunning = this.isWebSocketAvailable || outboxWritable;

        // Determine status
        let status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown' = 'unknown';
        if (outboxWritable && notifierReady) {
            status = 'healthy';
        } else if (outboxWritable || notifierReady) {
            status = 'degraded';
        } else {
            status = 'unhealthy';
        }

        return {
            status,
            daemonRunning,
            notifierReady,
            websocketConnected,
            outboxWritable,
            uptime: Date.now() - this.startTime,
        };
    }

    /**
     * Subscribe to health status change events.
     * Allows monitoring of SDK health in real-time.
     *
     * @param event - Event type to subscribe to
     * @param handler - Event handler function
     * @returns Unsubscribe function
     *
     * @example
     * ```typescript
     * const unsubscribe = sdk.onHealthEvent('component_unhealthy', (event) => {
     *   console.error('Component unhealthy:', event.component, event.message);
     * });
     *
     * // Later: unsubscribe();
     * ```
     */
    onHealthEvent(event: HealthEventType, handler: HealthEventHandler): () => void {
        return this.health.on(event, handler);
    }

    /**
     * Subscribe to all health events.
     *
     * @param handler - Event handler function
     * @returns Unsubscribe function
     *
     * @example
     * ```typescript
     * const unsubscribe = sdk.onAnyHealthEvent((event) => {
     *   console.log('Health event:', event.type, event.message);
     * });
     * ```
     */
    onAnyHealthEvent(handler: HealthEventHandler): () => void {
        return this.health.onAny(handler);
    }

    /**
     * Export monitoring data for external systems.
     * Returns a JSON-serializable object with all metrics.
     *
     * @returns Exportable monitoring data
     */
    exportMetrics(): Record<string, unknown> {
        return this.health.exportMetrics();
    }

    /**
     * Export metrics in Prometheus-compatible format.
     *
     * @returns Prometheus-formatted metrics string
     */
    exportPrometheusMetrics(): string {
        return this.health.exportPrometheusMetrics();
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
        await this.dispose();
    }
}

export default AIOSAgentSDK;
