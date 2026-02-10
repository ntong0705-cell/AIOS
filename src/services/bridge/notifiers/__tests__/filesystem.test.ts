/**
 * FileSystemNotifier Unit Tests
 * Tests for file-system based notification delivery.
 */

import * as fs from 'fs';
import * as path from 'path';
import { FileSystemNotifier } from '../filesystem';
import type { Receipt } from '@/services/kernel/courier';

describe('FileSystemNotifier', () => {
    const testDir = path.join(process.cwd(), 'test_callbacks');
    let notifier: FileSystemNotifier;

    beforeEach(async () => {
        // Clean up test directory
        if (fs.existsSync(testDir)) {
            fs.rmSync(testDir, { recursive: true });
        }

        notifier = new FileSystemNotifier(testDir);
        await notifier.initialize({});
    });

    afterEach(async () => {
        await notifier.dispose();

        // Clean up test directory
        if (fs.existsSync(testDir)) {
            fs.rmSync(testDir, { recursive: true });
        }
    });

    describe('initialization', () => {
        it('should create callbacks directory on initialize', async () => {
            expect(fs.existsSync(testDir)).toBe(true);
        });

        it('should report as supported in Node.js', () => {
            expect(notifier.isSupported()).toBe(true);
        });

        it('should throw if not initialized', async () => {
            const newNotifier = new FileSystemNotifier();
            await expect(newNotifier.notify('test', {} as Receipt)).rejects.toThrow('not initialized');
        });
    });

    describe('notify', () => {
        it('should write notification file', async () => {
            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt);

            const notificationPath = path.join(testDir, 'mail-123.notify');
            expect(fs.existsSync(notificationPath)).toBe(true);

            const content = JSON.parse(fs.readFileSync(notificationPath, 'utf-8'));
            expect(content.mailId).toBe('mail-123');
            expect(content.receipt.success).toBe(true);
            expect(content.type).toBe('receipt_ready');
            expect(content.timestamp).toBeGreaterThan(0);
        });

        it('should overwrite existing notification', async () => {
            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt);
            const firstContent = fs.readFileSync(path.join(testDir, 'mail-123.notify'), 'utf-8');

            await new Promise(resolve => setTimeout(resolve, 10));

            const receipt2: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: false,
                error: 'Failed',
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt2);
            const secondContent = fs.readFileSync(path.join(testDir, 'mail-123.notify'), 'utf-8');

            expect(firstContent).not.toBe(secondContent);
            expect(JSON.parse(secondContent).receipt.success).toBe(false);
        });
    });

    describe('subscribe', () => {
        it('should call callback when notification is written', async () => {
            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            const callback = vi.fn();
            notifier.subscribe('mail-123', callback);

            await notifier.notify('mail-123', receipt);

            // Wait for file watcher to trigger
            await new Promise(resolve => setTimeout(resolve, 100));

            expect(callback).toHaveBeenCalledTimes(1);
            expect(callback).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: 'receipt_ready',
                    mailId: 'mail-123',
                    receipt: expect.objectContaining({ success: true })
                })
            );
        });

        it('should call callback for existing notification', async () => {
            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            // Write notification first
            await notifier.notify('mail-123', receipt);

            const callback = vi.fn();
            notifier.subscribe('mail-123', callback);

            // Wait for async callback
            await new Promise(resolve => setTimeout(resolve, 10));

            expect(callback).toHaveBeenCalledTimes(1);
        });

        it('should support unsubscribe', async () => {
            const callback = vi.fn();
            const unsubscribe = notifier.subscribe('mail-123', callback);

            unsubscribe();

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt);

            // Wait for potential callback
            await new Promise(resolve => setTimeout(resolve, 100));

            // Callback should not be called after unsubscribe
            expect(callback).not.toHaveBeenCalled();
        });
    });

    describe('waitForNotification', () => {
        it('should resolve when notification is received', async () => {
            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            // Start waiting
            const waitPromise = notifier.waitForNotification('mail-123', 5000);

            // Write notification after a short delay
            setTimeout(() => notifier.notify('mail-123', receipt), 50);

            const event = await waitPromise;
            expect(event.mailId).toBe('mail-123');
            expect(event.receipt.success).toBe(true);
        });

        it('should reject on timeout', async () => {
            await expect(
                notifier.waitForNotification('mail-123', 100)
            ).rejects.toThrow('Timeout');
        });
    });

    describe('utility methods', () => {
        it('should get notification path', () => {
            const notificationPath = notifier.getNotificationPath('mail-123');
            // Use path.join to handle Windows vs Unix path separators
            const expectedPath = path.join(testDir, 'mail-123.notify');
            expect(notificationPath).toBe(expectedPath);
        });

        it('should check if notification exists', async () => {
            expect(notifier.hasNotification('mail-123')).toBe(false);

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt);
            expect(notifier.hasNotification('mail-123')).toBe(true);
        });

        it('should read notification', async () => {
            expect(notifier.readNotification('mail-123')).toBeNull();

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt);

            const event = notifier.readNotification('mail-123');
            expect(event).not.toBeNull();
            expect(event?.mailId).toBe('mail-123');
        });

        it('should delete notification', async () => {
            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt);
            expect(notifier.hasNotification('mail-123')).toBe(true);

            const deleted = notifier.deleteNotification('mail-123');
            expect(deleted).toBe(true);
            expect(notifier.hasNotification('mail-123')).toBe(false);
        });

        it('should return false when deleting non-existent notification', () => {
            const deleted = notifier.deleteNotification('non-existent');
            expect(deleted).toBe(false);
        });
    });
});
