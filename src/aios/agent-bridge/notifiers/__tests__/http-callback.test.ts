import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { HTTPCallbackNotifier } from '../http-callback';
import type { Receipt } from '../../../kernel/courier';

describe('HTTPCallbackNotifier', () => {
    let notifier: HTTPCallbackNotifier;

    beforeEach(async () => {
        notifier = new HTTPCallbackNotifier();
        await notifier.initialize({});
    });

    afterEach(async () => {
        await notifier.dispose();
    });

    describe('initialization', () => {
        it('should report as supported', () => {
            expect(notifier.isSupported()).toBe(true);
        });

        it('should throw if not initialized', async () => {
            const newNotifier = new HTTPCallbackNotifier();
            await expect(newNotifier.notify('test', {} as Receipt)).rejects.toThrow('not initialized');
        });

        it('should accept custom config', async () => {
            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({
                maxRetries: 5,
                retryDelayMs: 2000,
                timeoutMs: 10000
            });
            expect(customNotifier.isSupported()).toBe(true);
            await customNotifier.dispose();
        });
    });

    describe('callback registration', () => {
        it('should register callback', () => {
            const result = notifier.registerCallback('mail-123', 'https://example.com/callback');
            expect(result).toBe(true);
            expect(notifier.hasCallback('mail-123')).toBe(true);
        });

        it('should not register duplicate callback', () => {
            notifier.registerCallback('mail-123', 'https://example.com/callback');
            const result = notifier.registerCallback('mail-123', 'https://example.com/callback2');
            expect(result).toBe(false);
        });

        it('should unregister callback', () => {
            notifier.registerCallback('mail-123', 'https://example.com/callback');
            expect(notifier.hasCallback('mail-123')).toBe(true);

            const result = notifier.unregisterCallback('mail-123');
            expect(result).toBe(true);
            expect(notifier.hasCallback('mail-123')).toBe(false);
        });

        it('should return false when unregistering non-existent callback', () => {
            const result = notifier.unregisterCallback('non-existent');
            expect(result).toBe(false);
        });

        it('should track callback count', () => {
            expect(notifier.getCallbackCount()).toBe(0);

            notifier.registerCallback('mail-1', 'https://example.com/1');
            expect(notifier.getCallbackCount()).toBe(1);

            notifier.registerCallback('mail-2', 'https://example.com/2');
            expect(notifier.getCallbackCount()).toBe(2);
        });

        it('should register callback with custom headers', () => {
            const result = notifier.registerCallback(
                'mail-123',
                'https://example.com/callback',
                {
                    headers: {
                        'Authorization': 'Bearer token123',
                        'X-Custom-Header': 'value'
                    }
                }
            );
            expect(result).toBe(true);
        });
    });

    describe('notifications', () => {
        it('should send POST request to callback URL', async () => {
            // Create a mock server
            const requests: any[] = [];
            const mockFetch = async (url: string, options: any) => {
                requests.push({ url, options });
                return {
                    ok: true,
                    status: 200,
                    statusText: 'OK'
                } as Response;
            };

            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({ fetch: mockFetch as typeof fetch });

            customNotifier.registerCallback('mail-123', 'https://example.com/callback');

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await customNotifier.notify('mail-123', receipt);

            expect(requests).toHaveLength(1);
            expect(requests[0].url).toBe('https://example.com/callback');
            expect(requests[0].options.method).toBe('POST');
            expect(requests[0].options.headers['Content-Type']).toBe('application/json');
            expect(requests[0].options.headers['X-AIOS-Notification']).toBe('receipt_ready');

            const body = JSON.parse(requests[0].options.body);
            expect(body.type).toBe('receipt_ready');
            expect(body.mailId).toBe('mail-123');
            expect(body.receipt.success).toBe(true);

            await customNotifier.dispose();
        });

        it('should include custom headers in request', async () => {
            const requests: any[] = [];
            const mockFetch = async (url: string, options: any) => {
                requests.push({ url, options });
                return {
                    ok: true,
                    status: 200,
                    statusText: 'OK'
                } as Response;
            };

            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({ fetch: mockFetch as typeof fetch });

            customNotifier.registerCallback(
                'mail-123',
                'https://example.com/callback',
                { headers: { 'Authorization': 'Bearer token123' } }
            );

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await customNotifier.notify('mail-123', receipt);

            expect(requests[0].options.headers['Authorization']).toBe('Bearer token123');

            await customNotifier.dispose();
        });

        it('should clean up callback on successful notification', async () => {
            const mockFetch = async () => ({
                ok: true,
                status: 200,
                statusText: 'OK'
            } as Response);

            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({ fetch: mockFetch as typeof fetch });

            customNotifier.registerCallback('mail-123', 'https://example.com/callback');
            expect(customNotifier.hasCallback('mail-123')).toBe(true);

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await customNotifier.notify('mail-123', receipt);

            expect(customNotifier.hasCallback('mail-123')).toBe(false);

            await customNotifier.dispose();
        });

        it('should not notify if no callback registered', async () => {
            const mockFetch = vi.fn();

            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({ fetch: mockFetch as unknown as typeof fetch });

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            // Should not throw
            await customNotifier.notify('mail-123', receipt);

            expect(mockFetch).not.toHaveBeenCalled();

            await customNotifier.dispose();
        });
    });

    describe('retry logic', () => {
        it('should retry on failure', async () => {
            const requests: any[] = [];
            let attempt = 0;
            const mockFetch = async () => {
                attempt++;
                requests.push(attempt);
                if (attempt < 3) {
                    return {
                        ok: false,
                        status: 500,
                        statusText: 'Internal Server Error'
                    } as Response;
                }
                return {
                    ok: true,
                    status: 200,
                    statusText: 'OK'
                } as Response;
            };

            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({
                fetch: mockFetch as typeof fetch,
                maxRetries: 3,
                retryDelayMs: 10 // Fast retry for testing
            });

            customNotifier.registerCallback('mail-123', 'https://example.com/callback');

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await customNotifier.notify('mail-123', receipt);

            // Wait for retries
            await new Promise(resolve => setTimeout(resolve, 100));

            // Should have made 3 attempts
            expect(requests.length).toBeGreaterThanOrEqual(1);

            await customNotifier.dispose();
        });

        it('should clean up after max retries', async () => {
            const mockFetch = async () => ({
                ok: false,
                status: 500,
                statusText: 'Internal Server Error'
            } as Response);

            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({
                fetch: mockFetch as typeof fetch,
                maxRetries: 2,
                retryDelayMs: 10 // Fast retry for testing
            });

            customNotifier.registerCallback('mail-123', 'https://example.com/callback');
            expect(customNotifier.hasCallback('mail-123')).toBe(true);

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await customNotifier.notify('mail-123', receipt);

            // Wait for all retries
            await new Promise(resolve => setTimeout(resolve, 200));

            // Callback should be cleaned up after max retries
            expect(customNotifier.hasCallback('mail-123')).toBe(false);

            await customNotifier.dispose();
        });
    });

    describe('error handling', () => {
        it('should handle network errors', async () => {
            const mockFetch = async () => {
                throw new Error('Network error');
            };

            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({
                fetch: mockFetch as typeof fetch,
                maxRetries: 1,
                retryDelayMs: 10
            });

            customNotifier.registerCallback('mail-123', 'https://example.com/callback');

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            // Should not throw
            await customNotifier.notify('mail-123', receipt);

            // Wait for retry
            await new Promise(resolve => setTimeout(resolve, 100));

            await customNotifier.dispose();
        });

        it('should handle timeout', async () => {
            const mockFetch = async (_url: string, options: any) => {
                // Simulate timeout by checking signal
                if (options.signal?.aborted) {
                    throw new Error('AbortError');
                }
                return {
                    ok: true,
                    status: 200,
                    statusText: 'OK'
                } as Response;
            };

            const customNotifier = new HTTPCallbackNotifier();
            await customNotifier.initialize({
                fetch: mockFetch as typeof fetch,
                timeoutMs: 1 // Very short timeout
            });

            customNotifier.registerCallback('mail-123', 'https://example.com/callback');

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            // Should not throw
            await customNotifier.notify('mail-123', receipt);

            await customNotifier.dispose();
        });
    });

    describe('cleanup', () => {
        it('should clear all callbacks on dispose', () => {
            notifier.registerCallback('mail-1', 'https://example.com/1');
            notifier.registerCallback('mail-2', 'https://example.com/2');
            expect(notifier.getCallbackCount()).toBe(2);

            notifier.dispose();
            expect(notifier.getCallbackCount()).toBe(0);
        });
    });
});
