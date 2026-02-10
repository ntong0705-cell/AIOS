import * as fs from 'fs';
import * as path from 'path';
import type { Receipt } from '@/services/kernel/courier';
import type { NotificationEvent, NotificationType } from '../types';
import type { INotifier } from './base';

/**
 * FileSystemNotifier - A notifier that uses the filesystem for notification delivery.
 *
 * This notifier writes notification files to a designated callbacks directory.
 * SDK clients can watch for these files using fs.watch() or use the provided
 * subscribe() method to receive notifications.
 *
 * File format: `${callbacksDir}/${mailId}.notify`
 * Content: JSON containing { mailId, receipt, timestamp, type }
 */
export class FileSystemNotifier implements INotifier {
    readonly type = 'filesystem';

    private callbacksDir: string;
    private watchers: Map<string, fs.FSWatcher> = new Map();
    private callbacks: Map<string, Set<(event: NotificationEvent) => void>> = new Map();
    private initialized = false;

    constructor(callbacksDir: string = 'aios_bus/callbacks') {
        this.callbacksDir = callbacksDir;
    }

    /**
     * Initialize the notifier by ensuring the callbacks directory exists.
     */
    async initialize(config: Record<string, unknown>): Promise<void> {
        if (config.callbacksDir) {
            this.callbacksDir = config.callbacksDir as string;
        }

        // Ensure the callbacks directory exists
        if (!fs.existsSync(this.callbacksDir)) {
            fs.mkdirSync(this.callbacksDir, { recursive: true });
        }

        this.initialized = true;
    }

    /**
     * Check if this notifier is supported in the current environment.
     * File system notifier is supported in Node.js environments.
     */
    isSupported(): boolean {
        return typeof process !== 'undefined' && process.versions?.node !== undefined;
    }

    /**
     * Send a notification by writing a .notify file.
     */
    async notify(mailId: string, receipt: Receipt): Promise<void> {
        this.ensureInitialized();

        const notificationPath = path.join(this.callbacksDir, `${mailId}.notify`);
        const notificationData = {
            mailId,
            receipt,
            timestamp: Date.now(),
            type: 'receipt_ready' as NotificationType
        };

        // Write atomically using a temp file then rename
        const tempPath = `${notificationPath}.tmp`;

        try {
            await fs.promises.writeFile(tempPath, JSON.stringify(notificationData, null, 2));
            await fs.promises.rename(tempPath, notificationPath);
        } catch (error) {
            // Clean up temp file if it exists
            try {
                if (fs.existsSync(tempPath)) {
                    fs.unlinkSync(tempPath);
                }
            } catch {
                // Ignore cleanup errors
            }
            throw error;
        }
    }

    /**
     * Subscribe to notifications for a specific mailId.
     * Returns an unsubscribe function.
     *
     * Usage:
     * ```typescript
     * const unsubscribe = notifier.subscribe(mailId, (event) => {
     *   console.log('Notification received:', event);
     * });
     * // Later: unsubscribe();
     * ```
     */
    subscribe(mailId: string, callback: (event: NotificationEvent) => void): () => void {
        this.ensureInitialized();

        // Register the callback
        if (!this.callbacks.has(mailId)) {
            this.callbacks.set(mailId, new Set());
        }
        this.callbacks.get(mailId)!.add(callback);

        // Set up file watcher if not already watching
        if (!this.watchers.has(mailId)) {
            this.setupWatcher(mailId);
        }

        // Check if notification file already exists (in case of race condition)
        this.checkExistingNotification(mailId, callback);

        // Return unsubscribe function
        return () => {
            this.unsubscribe(mailId, callback);
        };
    }

    /**
     * Wait for a notification for a specific mailId.
     * Returns a promise that resolves when the notification is received.
     *
     * Usage:
     * ```typescript
     * const event = await notifier.waitForNotification(mailId, 30000);
     * ```
     */
    async waitForNotification(mailId: string, timeoutMs: number = 60000): Promise<NotificationEvent> {
        this.ensureInitialized();

        return new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
                this.unsubscribe(mailId, callback);
                reject(new Error(`Timeout waiting for notification for mail ${mailId}`));
            }, timeoutMs);

            const callback = (event: NotificationEvent) => {
                clearTimeout(timeoutId);
                this.unsubscribe(mailId, callback);
                resolve(event);
            };

            this.subscribe(mailId, callback);
        });
    }

    /**
     * Clean up resources and close all watchers.
     */
    async dispose(): Promise<void> {
        // Close all watchers
        this.watchers.forEach((watcher, _mailId) => {
            watcher.close();
        });
        this.watchers.clear();
        this.callbacks.clear();
        this.initialized = false;
    }

    /**
     * Get the path to the notification file for a mailId.
     */
    getNotificationPath(mailId: string): string {
        return path.join(this.callbacksDir, `${mailId}.notify`);
    }

    /**
     * Check if a notification file exists for a mailId.
     */
    hasNotification(mailId: string): boolean {
        const notificationPath = this.getNotificationPath(mailId);
        return fs.existsSync(notificationPath);
    }

    /**
     * Read a notification file for a mailId.
     * Returns null if the file doesn't exist.
     */
    readNotification(mailId: string): NotificationEvent | null {
        const notificationPath = this.getNotificationPath(mailId);

        if (!fs.existsSync(notificationPath)) {
            return null;
        }

        try {
            const content = fs.readFileSync(notificationPath, 'utf-8');
            return JSON.parse(content) as NotificationEvent;
        } catch (error) {
            console.error(`[FileSystemNotifier] Failed to read notification for ${mailId}:`, error);
            return null;
        }
    }

    /**
     * Delete a notification file for a mailId.
     */
    deleteNotification(mailId: string): boolean {
        const notificationPath = this.getNotificationPath(mailId);

        if (fs.existsSync(notificationPath)) {
            try {
                fs.unlinkSync(notificationPath);
                return true;
            } catch (error) {
                console.error(`[FileSystemNotifier] Failed to delete notification for ${mailId}:`, error);
                return false;
            }
        }

        return false;
    }

    private ensureInitialized(): void {
        if (!this.initialized) {
            throw new Error('FileSystemNotifier not initialized. Call initialize() first.');
        }
    }

    private setupWatcher(mailId: string): void {
        const notificationPath = this.getNotificationPath(mailId);

        // Use fs.watchFile for better compatibility, or fs.watch for efficiency
        const watcher = fs.watch(this.callbacksDir, (eventType, filename) => {
            if (filename === `${mailId}.notify` && eventType === 'rename') {
                this.handleNotificationFile(mailId);
            }
        });

        this.watchers.set(mailId, watcher);
    }

    private handleNotificationFile(mailId: string): void {
        const event = this.readNotification(mailId);

        if (event) {
            const callbacks = this.callbacks.get(mailId);
            if (callbacks) {
                callbacks.forEach(callback => {
                    try {
                        callback(event);
                    } catch (error) {
                        console.error(`[FileSystemNotifier] Callback error for ${mailId}:`, error);
                    }
                });
            }
        }
    }

    private checkExistingNotification(mailId: string, callback: (event: NotificationEvent) => void): void {
        const event = this.readNotification(mailId);
        if (event) {
            // Use setImmediate to ensure async behavior
            setImmediate(() => {
                try {
                    callback(event);
                } catch (error) {
                    console.error(`[FileSystemNotifier] Callback error for ${mailId}:`, error);
                }
            });
        }
    }

    private unsubscribe(mailId: string, callback: (event: NotificationEvent) => void): void {
        const callbacks = this.callbacks.get(mailId);
        if (callbacks) {
            callbacks.delete(callback);

            // If no more callbacks for this mailId, clean up the watcher
            if (callbacks.size === 0) {
                const watcher = this.watchers.get(mailId);
                if (watcher) {
                    watcher.close();
                    this.watchers.delete(mailId);
                }
                this.callbacks.delete(mailId);
            }
        }
    }
}
