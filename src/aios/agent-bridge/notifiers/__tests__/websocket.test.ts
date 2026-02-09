import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import WebSocket from 'ws';
import { WebSocketNotifier } from '../websocket';
import type { Receipt } from '../../../kernel/courier';

describe('WebSocketNotifier', () => {
    let notifier: WebSocketNotifier;

    beforeEach(async () => {
        notifier = new WebSocketNotifier();
        await notifier.initialize({ port: 0 }); // Use random port
    });

    afterEach(async () => {
        await notifier.dispose();
    });

    describe('initialization', () => {
        it('should start server on random port', async () => {
            const port = notifier.getPort();
            expect(port).toBeGreaterThan(0);
        });

        it('should report as supported', () => {
            expect(notifier.isSupported()).toBe(true);
        });

        it('should throw if not initialized', () => {
            const newNotifier = new WebSocketNotifier();
            expect(() => newNotifier.getPort()).toThrow('not initialized');
        });
    });

    describe('client connections', () => {
        it('should accept WebSocket connections', async () => {
            const url = notifier.getUrl();
            const ws = new WebSocket(url);

            await new Promise<void>((resolve, reject) => {
                ws.on('open', resolve);
                ws.on('error', reject);
            });

            expect(ws.readyState).toBe(WebSocket.OPEN);
            ws.close();
        });

        it('should send connected message on connect', async () => {
            const url = notifier.getUrl();
            const ws = new WebSocket(url);

            const message = await new Promise<any>((resolve) => {
                ws.on('message', (data) => {
                    resolve(JSON.parse(data.toString()));
                });
            });

            expect(message.type).toBe('connected');
            ws.close();
        });

        it('should track client count', async () => {
            expect(notifier.getClientCount()).toBe(0);

            const url = notifier.getUrl();
            const ws1 = new WebSocket(url);
            const ws2 = new WebSocket(url);

            await new Promise<void>((resolve) => {
                let connected = 0;
                const check = () => {
                    connected++;
                    if (connected === 2) resolve();
                };
                ws1.on('open', check);
                ws2.on('open', check);
            });

            expect(notifier.getClientCount()).toBe(2);

            ws1.close();
            ws2.close();
        });
    });

    describe('subscriptions', () => {
        it('should subscribe via query params', async () => {
            const url = `${notifier.getUrl()}?mailId=mail-123`;
            const ws = new WebSocket(url);

            await new Promise<void>((resolve) => {
                ws.on('open', resolve);
            });

            expect(notifier.getSubscribers('mail-123')).toBe(1);
            ws.close();
        });

        it('should subscribe via message', async () => {
            const url = notifier.getUrl();
            const ws = new WebSocket(url);

            await new Promise<void>((resolve) => {
                ws.on('open', resolve);
            });

            ws.send(JSON.stringify({ type: 'subscribe', mailId: 'mail-456' }));

            // Wait for subscription to process
            await new Promise(resolve => setTimeout(resolve, 50));

            expect(notifier.getSubscribers('mail-456')).toBe(1);
            ws.close();
        });

        it('should unsubscribe via message', async () => {
            const url = notifier.getUrl();
            const ws = new WebSocket(url);

            await new Promise<void>((resolve) => {
                ws.on('open', resolve);
            });

            ws.send(JSON.stringify({ type: 'subscribe', mailId: 'mail-789' }));
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(notifier.getSubscribers('mail-789')).toBe(1);

            ws.send(JSON.stringify({ type: 'unsubscribe', mailId: 'mail-789' }));
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(notifier.getSubscribers('mail-789')).toBe(0);

            ws.close();
        });
    });

    describe('notifications', () => {
        it('should send notification to subscribed clients', async () => {
            const url = `${notifier.getUrl()}?mailId=mail-123`;
            const ws = new WebSocket(url);

            const messages: any[] = [];
            ws.on('message', (data) => {
                messages.push(JSON.parse(data.toString()));
            });

            // Wait for connection
            await new Promise<void>((resolve) => {
                ws.on('open', resolve);
            });

            // Skip connected message
            await new Promise(resolve => setTimeout(resolve, 50));

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt);

            // Wait for notification
            await new Promise(resolve => setTimeout(resolve, 50));

            const notification = messages.find(m => m.type === 'receipt_ready');
            expect(notification).toBeDefined();
            expect(notification.mailId).toBe('mail-123');
            expect(notification.receipt.success).toBe(true);

            ws.close();
        });

        it('should not send notification to unsubscribed clients', async () => {
            const url1 = `${notifier.getUrl()}?mailId=mail-123`;
            const url2 = `${notifier.getUrl()}?mailId=mail-456`;

            const ws1 = new WebSocket(url1);
            const ws2 = new WebSocket(url2);

            const messages1: any[] = [];
            const messages2: any[] = [];

            ws1.on('message', (data) => messages1.push(JSON.parse(data.toString())));
            ws2.on('message', (data) => messages2.push(JSON.parse(data.toString())));

            // Wait for connections
            await new Promise<void>((resolve) => {
                let connected = 0;
                const check = () => { if (++connected === 2) resolve(); };
                ws1.on('open', check);
                ws2.on('open', check);
            });

            await new Promise(resolve => setTimeout(resolve, 50));

            const receipt: Receipt = {
                mailId: 'mail-123',
                sessionId: 'session-456',
                success: true,
                timestamp: Date.now()
            };

            await notifier.notify('mail-123', receipt);

            // Wait for notification
            await new Promise(resolve => setTimeout(resolve, 50));

            // ws1 should receive the notification
            expect(messages1.some(m => m.type === 'receipt_ready')).toBe(true);

            // ws2 should not receive the notification
            expect(messages2.some(m => m.type === 'receipt_ready')).toBe(false);

            ws1.close();
            ws2.close();
        });

        it('should broadcast to all clients', async () => {
            const url = notifier.getUrl();
            const ws1 = new WebSocket(url);
            const ws2 = new WebSocket(url);

            const messages1: any[] = [];
            const messages2: any[] = [];

            ws1.on('message', (data) => messages1.push(JSON.parse(data.toString())));
            ws2.on('message', (data) => messages2.push(JSON.parse(data.toString())));

            // Wait for connections
            await new Promise<void>((resolve) => {
                let connected = 0;
                const check = () => { if (++connected === 2) resolve(); };
                ws1.on('open', check);
                ws2.on('open', check);
            });

            await new Promise(resolve => setTimeout(resolve, 50));

            notifier.broadcast({ type: 'system', message: 'Hello all' });

            // Wait for broadcast
            await new Promise(resolve => setTimeout(resolve, 50));

            expect(messages1.some(m => m.type === 'system')).toBe(true);
            expect(messages2.some(m => m.type === 'system')).toBe(true);

            ws1.close();
            ws2.close();
        });
    });

    describe('ping/pong', () => {
        it('should respond to ping', async () => {
            const url = notifier.getUrl();
            const ws = new WebSocket(url);

            const messages: any[] = [];
            ws.on('message', (data) => {
                messages.push(JSON.parse(data.toString()));
            });

            await new Promise<void>((resolve) => {
                ws.on('open', resolve);
            });

            // Skip connected message
            await new Promise(resolve => setTimeout(resolve, 50));

            ws.send(JSON.stringify({ type: 'ping' }));

            // Wait for pong
            await new Promise(resolve => setTimeout(resolve, 50));

            expect(messages.some(m => m.type === 'pong')).toBe(true);

            ws.close();
        });
    });

    describe('cleanup', () => {
        it('should clean up clients on dispose', async () => {
            const url = notifier.getUrl();
            const ws = new WebSocket(url);

            await new Promise<void>((resolve) => {
                ws.on('open', resolve);
            });

            expect(notifier.getClientCount()).toBe(1);

            await notifier.dispose();

            expect(notifier.getClientCount()).toBe(0);
            // WebSocket may take a moment to close, wait for it
            await new Promise<void>((resolve) => {
                if (ws.readyState === WebSocket.CLOSED) {
                    resolve();
                } else {
                    ws.on('close', resolve);
                }
            });
            expect(ws.readyState).toBe(WebSocket.CLOSED);
        });
    });
});
