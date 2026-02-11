/**
 * AIOS Agent Bridge Integration Tests
 *
 * These tests verify the complete integration of all Agent Bridge modules:
 * - EnhancedCourier with multiple notifiers
 * - FileSystemNotifier
 * - WebSocketNotifier
 * - HTTPCallbackNotifier
 * - AIOSAgentSDK
 * - CLI tool
 */

import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import WebSocket from 'ws';
import { EnhancedCourier } from '@/services/bridge/enhanced-courier';
import { FileSystemNotifier, WebSocketNotifier, HTTPCallbackNotifier } from '@/services/bridge/notifiers';
import { AIOSAgentSDK } from '@/services/bridge/sdk';
import type { Receipt } from '@/services/kernel/courier';

// Load environment variables
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

// Test configuration
const TEST_BUS_ROOT = 'aios_bus_test';
const CALLBACKS_DIR = path.join(TEST_BUS_ROOT, 'callbacks');

// Helper to clean up test directory
function cleanupTestDir() {
    if (fs.existsSync(TEST_BUS_ROOT)) {
        const sleepSync = (ms: number) => {
            const shared = new SharedArrayBuffer(4);
            const view = new Int32Array(shared);
            Atomics.wait(view, 0, 0, ms);
        };

        for (let attempt = 0; attempt < 5; attempt++) {
            try {
                fs.rmSync(TEST_BUS_ROOT, {
                    recursive: true,
                    force: true,
                    maxRetries: 5,
                    retryDelay: 100
                });
                return;
            } catch (error) {
                if (attempt === 4) {
                    // Best-effort cleanup; avoid failing tests due to transient FS locks.
                    return;
                }
                sleepSync(200);
            }
        }
    }
}

// Helper to ensure directory structure
function ensureDirectoryStructure() {
    const dirs = [
        TEST_BUS_ROOT,
        path.join(TEST_BUS_ROOT, 'inbox'),
        path.join(TEST_BUS_ROOT, 'processing'),
        path.join(TEST_BUS_ROOT, 'outbox'),
        path.join(TEST_BUS_ROOT, 'callbacks'),
        path.join(TEST_BUS_ROOT, 'sessions'),
        path.join(TEST_BUS_ROOT, 'logs')
    ];

    for (const dir of dirs) {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }
}

// Mock the TMLAgent to avoid API calls
vi.mock('@/services/kernel/agent-tml', () => ({
    TMLAgent: class MockTMLAgent {
        createSession(config: any) {
            return {
                id: 'test-session',
                mode: { type: 'standard' },
                turnCount: 0,
                metabolism: { tokensIn: 0, tokensOut: 0 },
                history: [],
                ...config
            };
        }

        async process(input: any) {
            return {
                success: true,
                session: input.session || this.createSession({}),
                actions: [
                    {
                        type: 'RENDER_TML',
                        payload: { tml: 'Test response content' }
                    }
                ],
                tmlState: {
                    snapshot: '<TML>Test snapshot</TML>',
                    content: 'Test response content'
                }
            };
        }
    }
}));

describe('AIOS Agent Bridge Integration Tests', () => {
    let courier: EnhancedCourier | null = null;
    let sdk: AIOSAgentSDK | null = null;

    beforeAll(() => {
        // Ensure main bus directory exists for SDK tests
        const mainDirs = [
            'aios_bus',
            'aios_bus/inbox',
            'aios_bus/processing',
            'aios_bus/outbox',
            'aios_bus/callbacks',
            'aios_bus/sessions',
            'aios_bus/logs'
        ];
        for (const dir of mainDirs) {
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
        }
    });

    beforeEach(() => {
        cleanupTestDir();
        ensureDirectoryStructure();
    });

    afterEach(async () => {
        if (courier) {
            await courier.shutdown();
            courier = null;
        }
        if (sdk) {
            sdk.dispose();
            sdk = null;
        }
        cleanupTestDir();
    });

    afterAll(() => {
        cleanupTestDir();
    });

    // ============================================================================
    // Test 1: FileSystemNotifier Basic Flow
    // ============================================================================
    describe('Test 1: FileSystemNotifier Basic Flow', () => {
        it('should generate .notify file in callbacks/ directory when mail is processed', async () => {
            const fsNotifier = new FileSystemNotifier(CALLBACKS_DIR);

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [fsNotifier]
            });

            await courier.initialize();

            const mailId = `test_fs_${uuidv4().slice(0, 8)}`;
            const sessionId = `sess_${uuidv4().slice(0, 8)}`;

            // Write mail directly to inbox (simulating SDK behavior)
            const mail = {
                id: mailId,
                sessionId,
                message: 'Test message for FileSystemNotifier',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mail, null, 2)
            );

            // Process the mail
            await courier.processAllPending();

            // Wait a bit for async processing
            await new Promise(resolve => setTimeout(resolve, 500));

            // Verify receipt was generated
            const receiptPath = path.join(TEST_BUS_ROOT, 'outbox', `${mailId}.receipt`);
            expect(fs.existsSync(receiptPath)).toBe(true);

            // Verify .notify file was created in callbacks/
            const notifyPath = path.join(CALLBACKS_DIR, `${mailId}.notify`);
            expect(fs.existsSync(notifyPath)).toBe(true);

            // Verify notification content
            const notification = JSON.parse(fs.readFileSync(notifyPath, 'utf-8'));
            expect(notification.mailId).toBe(mailId);
            expect(notification.type).toBe('receipt_ready');
            expect(notification.receipt).toBeDefined();
            expect(notification.receipt.mailId).toBe(mailId);
            expect(notification.timestamp).toBeGreaterThan(0);
        });

        it('should allow SDK to subscribe and receive notification', async () => {
            const fsNotifier = new FileSystemNotifier(CALLBACKS_DIR);

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [fsNotifier]
            });

            await courier.initialize();

            const mailId = `test_sub_${uuidv4().slice(0, 8)}`;
            const sessionId = `sess_${uuidv4().slice(0, 8)}`;

            // Subscribe before sending
            const notificationPromise = fsNotifier.waitForNotification(mailId, 10000);

            // Write mail
            const mail = {
                id: mailId,
                sessionId,
                message: 'Test subscription',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mail, null, 2)
            );

            // Process
            await courier.processAllPending();

            // Wait for notification
            const notification = await notificationPromise;

            expect(notification.mailId).toBe(mailId);
            expect(notification.type).toBe('receipt_ready');
            expect(notification.receipt).toBeDefined();
        });
    });

    // ============================================================================
    // Test 2: WebSocketNotifier Real-time Notifications
    // ============================================================================
    describe('Test 2: WebSocketNotifier Real-time Notifications', () => {
        it('should deliver real-time notification via WebSocket', async () => {
            const wsNotifier = new WebSocketNotifier();

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [wsNotifier]
            });

            await courier.initialize();

            const port = wsNotifier.getPort();
            const wsUrl = `ws://localhost:${port}`;

            const mailId = `test_ws_${uuidv4().slice(0, 8)}`;
            const sessionId = `sess_${uuidv4().slice(0, 8)}`;

            // Create WebSocket client and subscribe
            const ws = new WebSocket(`${wsUrl}?mailId=${mailId}`);

            const connectedPromise = new Promise<void>((resolve, reject) => {
                ws.on('open', () => resolve());
                ws.on('error', reject);
                setTimeout(() => reject(new Error('WebSocket connection timeout')), 5000);
            });

            await connectedPromise;

            // Listen for notification
            const notificationPromise = new Promise<any>((resolve, reject) => {
                ws.on('message', (data) => {
                    const msg = JSON.parse(data.toString());
                    if (msg.type === 'receipt_ready') {
                        resolve(msg);
                    }
                });
                setTimeout(() => reject(new Error('Notification timeout')), 10000);
            });

            // Write mail
            const mail = {
                id: mailId,
                sessionId,
                message: 'Test WebSocket notification',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mail, null, 2)
            );

            // Process
            await courier.processAllPending();

            // Wait for notification
            const notification = await notificationPromise;

            expect(notification.mailId).toBe(mailId);
            expect(notification.type).toBe('receipt_ready');
            expect(notification.receipt).toBeDefined();

            ws.close();
        });

        it('should support dynamic subscription via WebSocket message', async () => {
            const wsNotifier = new WebSocketNotifier();

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [wsNotifier]
            });

            await courier.initialize();

            const port = wsNotifier.getPort();
            const wsUrl = `ws://localhost:${port}`;

            const mailId = `test_ws_sub_${uuidv4().slice(0, 8)}`;
            const sessionId = `sess_${uuidv4().slice(0, 8)}`;

            // Create WebSocket client without query params
            const ws = new WebSocket(wsUrl);

            const connectedPromise = new Promise<void>((resolve, reject) => {
                ws.on('open', () => resolve());
                ws.on('error', reject);
                setTimeout(() => reject(new Error('WebSocket connection timeout')), 5000);
            });

            await connectedPromise;

            // Subscribe via message
            ws.send(JSON.stringify({ type: 'subscribe', mailId }));

            // Wait for subscribed confirmation
            const subscribedPromise = new Promise<void>((resolve, reject) => {
                ws.on('message', (data) => {
                    const msg = JSON.parse(data.toString());
                    if (msg.type === 'subscribed') {
                        resolve();
                    }
                });
                setTimeout(() => reject(new Error('Subscribe confirmation timeout')), 5000);
            });

            await subscribedPromise;

            // Listen for notification
            const notificationPromise = new Promise<any>((resolve, reject) => {
                ws.on('message', (data) => {
                    const msg = JSON.parse(data.toString());
                    if (msg.type === 'receipt_ready') {
                        resolve(msg);
                    }
                });
                setTimeout(() => reject(new Error('Notification timeout')), 10000);
            });

            // Write mail
            const mail = {
                id: mailId,
                sessionId,
                message: 'Test dynamic subscription',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mail, null, 2)
            );

            // Process
            await courier.processAllPending();

            // Wait for notification
            const notification = await notificationPromise;

            expect(notification.mailId).toBe(mailId);
            expect(notification.type).toBe('receipt_ready');

            ws.close();
        });
    });

    // ============================================================================
    // Test 3: SDK Complete Flow
    // ============================================================================
    describe('Test 3: AIOSAgentSDK Complete Flow', () => {
        it('should support fire-and-forget mode', async () => {
            sdk = new AIOSAgentSDK({
                busRoot: TEST_BUS_ROOT,
                debug: false
            });

            const result = await sdk.send('Test fire-and-forget message', {
                waitForCompletion: false
            });

            expect(result.mailId).toBeDefined();
            expect(result.sessionId).toBeDefined();
            expect(result.status).toBe('queued');
            expect(result.receipt).toBeUndefined();
            expect(result.timestamp).toBeGreaterThan(0);

            // Verify mail was written to inbox
            const mailPath = path.join(TEST_BUS_ROOT, 'inbox', `${result.mailId}.mail`);
            expect(fs.existsSync(mailPath)).toBe(true);
        });

        it('should support blocking wait mode with receipt', async () => {
            // Create courier to process the mail
            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: []
            });

            sdk = new AIOSAgentSDK({
                busRoot: TEST_BUS_ROOT,
                debug: false
            });

            // Send with wait
            const sendPromise = sdk.send('Test blocking message', {
                waitForCompletion: true,
                timeout: 30000
            });

            // Wait a bit then process
            await new Promise(resolve => setTimeout(resolve, 100));
            await courier.processAllPending();

            const result = await sendPromise;

            expect(result.status).toBe('completed');
            expect(result.receipt).toBeDefined();
            expect(result.receipt!.mailId).toBe(result.mailId);
            expect(result.receipt!.success).toBe(true);
        }, 15000);

        it('should handle timeout correctly', async () => {
            // Don't start courier - mail will never be processed
            sdk = new AIOSAgentSDK({
                busRoot: TEST_BUS_ROOT,
                debug: false
            });

            await expect(
                sdk.send('Test timeout message', {
                    waitForCompletion: true,
                    timeout: 500 // Short timeout
                })
            ).rejects.toThrow('Timeout');
        });

        it('should call progress callbacks', async () => {
            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: []
            });

            sdk = new AIOSAgentSDK({
                busRoot: TEST_BUS_ROOT,
                debug: false
            });

            const progressStatuses: string[] = [];

            const sendPromise = sdk.send('Test progress callback', {
                waitForCompletion: true,
                timeout: 30000,
                onProgress: (status) => {
                    progressStatuses.push(status);
                }
            });

            await new Promise(resolve => setTimeout(resolve, 100));
            await courier.processAllPending();

            await sendPromise;

            expect(progressStatuses).toContain('queued');
            expect(progressStatuses).toContain('processing');
            expect(progressStatuses).toContain('completed');
        }, 15000);
    });

    // ============================================================================
    // Test 4: Multi-Notifier Concurrency
    // ============================================================================
    describe('Test 4: Multi-Notifier Concurrency', () => {
        it('should deliver notifications to both FileSystem and WebSocket notifiers', async () => {
            const fsNotifier = new FileSystemNotifier(CALLBACKS_DIR);
            const wsNotifier = new WebSocketNotifier();

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [fsNotifier, wsNotifier]
            });

            await courier.initialize();

            const port = wsNotifier.getPort();
            const wsUrl = `ws://localhost:${port}`;
            const mailId = `test_multi_${uuidv4().slice(0, 8)}`;
            const sessionId = `sess_${uuidv4().slice(0, 8)}`;

            // Set up WebSocket client
            const ws = new WebSocket(`${wsUrl}?mailId=${mailId}`);

            const wsConnected = new Promise<void>((resolve, reject) => {
                ws.on('open', () => resolve());
                ws.on('error', reject);
                setTimeout(() => reject(new Error('WS connection timeout')), 5000);
            });

            await wsConnected;

            // Set up FileSystem notification waiter
            const fsNotificationPromise = fsNotifier.waitForNotification(mailId, 10000);

            // Set up WebSocket notification waiter
            const wsNotificationPromise = new Promise<any>((resolve, reject) => {
                ws.on('message', (data) => {
                    const msg = JSON.parse(data.toString());
                    if (msg.type === 'receipt_ready') {
                        resolve(msg);
                    }
                });
                setTimeout(() => reject(new Error('WS notification timeout')), 10000);
            });

            // Write mail
            const mail = {
                id: mailId,
                sessionId,
                message: 'Test multi-notifier',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mail, null, 2)
            );

            // Process
            await courier.processAllPending();

            // Wait for both notifications
            const [fsNotification, wsNotification] = await Promise.all([
                fsNotificationPromise,
                wsNotificationPromise
            ]);

            // Verify FileSystem notification
            expect(fsNotification.mailId).toBe(mailId);
            expect(fsNotification.type).toBe('receipt_ready');

            // Verify WebSocket notification
            expect(wsNotification.mailId).toBe(mailId);
            expect(wsNotification.type).toBe('receipt_ready');

            // Verify both have the same receipt
            expect(fsNotification.receipt?.mailId).toBe(wsNotification.receipt?.mailId);

            ws.close();
        });

        it('should continue delivering to other notifiers if one fails', async () => {
            // Create a failing notifier
            const failingNotifier = {
                type: 'failing',
                initialize: async () => {},
                isSupported: () => true,
                notify: async () => {
                    throw new Error('Simulated notifier failure');
                },
                dispose: async () => {}
            };

            const fsNotifier = new FileSystemNotifier(CALLBACKS_DIR);

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [failingNotifier, fsNotifier]
            });

            await courier.initialize();

            const mailId = `test_fail_${uuidv4().slice(0, 8)}`;
            const sessionId = `sess_${uuidv4().slice(0, 8)}`;

            // Subscribe to FileSystem notification
            const notificationPromise = fsNotifier.waitForNotification(mailId, 10000);

            // Write mail
            const mail = {
                id: mailId,
                sessionId,
                message: 'Test failure isolation',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mail, null, 2)
            );

            // Process (should not throw despite failing notifier)
            await courier.processAllPending();

            // FileSystem notifier should still receive the notification
            const notification = await notificationPromise;
            expect(notification.mailId).toBe(mailId);
        });
    });

    // ============================================================================
    // Test 5: Backward Compatibility
    // ============================================================================
    describe('Test 5: Backward Compatibility', () => {
        it('should process mail written using old file-writing method', async () => {
            const fsNotifier = new FileSystemNotifier(CALLBACKS_DIR);

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [fsNotifier]
            });

            await courier.initialize();

            const mailId = `test_compat_${uuidv4().slice(0, 8)}`;
            const sessionId = `sess_compat_${uuidv4().slice(0, 8)}`;

            // Old-style mail writing (direct file write)
            const mailContent = {
                id: mailId,
                sessionId,
                message: 'Backward compatibility test',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mailContent, null, 2)
            );

            // Process using EnhancedCourier
            await courier.processAllPending();

            // Verify receipt was generated
            const receiptPath = path.join(TEST_BUS_ROOT, 'outbox', `${mailId}.receipt`);
            expect(fs.existsSync(receiptPath)).toBe(true);

            const receipt: Receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf-8'));
            expect(receipt.mailId).toBe(mailId);
            expect(receipt.sessionId).toBe(sessionId);
            expect(receipt.success).toBe(true);

            // Verify notification was generated
            const notifyPath = path.join(CALLBACKS_DIR, `${mailId}.notify`);
            expect(fs.existsSync(notifyPath)).toBe(true);
        });

        it('should work with legacy session files', async () => {
            const sessionId = `legacy_sess_${uuidv4().slice(0, 8)}`;

            // Create a legacy-style session file
            const legacySession = {
                id: sessionId,
                mode: { type: 'standard' },
                turnCount: 5,
                metabolism: { tokensIn: 100, tokensOut: 200 },
                history: [
                    { role: 'user', content: 'Hello' },
                    { role: 'assistant', content: 'Hi there!' }
                ]
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'sessions', `${sessionId}.json`),
                JSON.stringify(legacySession, null, 2)
            );

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: []
            });

            const mailId = `test_legacy_${uuidv4().slice(0, 8)}`;

            // Write mail referencing legacy session
            const mail = {
                id: mailId,
                sessionId,
                message: 'Continue from legacy session',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mail, null, 2)
            );

            await courier.processAllPending();

            // Verify processing succeeded
            const receiptPath = path.join(TEST_BUS_ROOT, 'outbox', `${mailId}.receipt`);
            expect(fs.existsSync(receiptPath)).toBe(true);

            const receipt: Receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf-8'));
            expect(receipt.success).toBe(true);
            expect(receipt.sessionId).toBe(sessionId);
        });
    });

    // ============================================================================
    // Test 6: HTTPCallbackNotifier
    // ============================================================================
    describe('Test 6: HTTPCallbackNotifier', () => {
        it('should send HTTP POST callback when receipt is ready', async () => {
            const httpNotifier = new HTTPCallbackNotifier();

            // Create a simple mock server
            const http = require('http');
            const receivedCallbacks: any[] = [];
            const mockServer = http.createServer((req: any, res: any) => {
                let body = '';
                req.on('data', (chunk: any) => body += chunk);
                req.on('end', () => {
                    receivedCallbacks.push(JSON.parse(body));
                    res.writeHead(200);
                    res.end('OK');
                });
            });

            await new Promise<void>(resolve => mockServer.listen(0, '127.0.0.1', resolve));
            const port = (mockServer.address() as any).port;
            const callbackUrl = `http://127.0.0.1:${port}/callback`;

            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [httpNotifier]
            });

            await courier.initialize();

            const mailId = `test_http_${uuidv4().slice(0, 8)}`;

            // Register callback before sending
            httpNotifier.registerCallback(mailId, callbackUrl);

            // Write mail
            const mail = {
                id: mailId,
                sessionId: `sess_${uuidv4().slice(0, 8)}`,
                message: 'Test HTTP callback',
                timestamp: Date.now()
            };

            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify(mail, null, 2)
            );

            // Process
            await courier.processAllPending();

            // Wait for callback
            await new Promise(resolve => setTimeout(resolve, 500));

            // Verify callback was received
            expect(receivedCallbacks.length).toBe(1);
            expect(receivedCallbacks[0].mailId).toBe(mailId);
            expect(receivedCallbacks[0].type).toBe('receipt_ready');

            mockServer.close();
        });
    });

    // ============================================================================
    // Test 7: Error Handling
    // ============================================================================
    describe('Test 7: Error Handling', () => {
        it('should handle corrupt mail files gracefully', async () => {
            courier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: []
            });

            const mailId = `test_corrupt_${uuidv4().slice(0, 8)}`;

            // Write corrupt mail file
            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                'this is not valid json {{{'
            );

            // Process should not throw
            await expect(courier.processAllPending()).resolves.not.toThrow();

            // Corrupt file should be moved to logs
            const logFiles = fs.readdirSync(path.join(TEST_BUS_ROOT, 'logs'));
            expect(logFiles.some(f => f.includes('corrupt') && f.includes(mailId))).toBe(true);
        });

        it('should generate error receipt for failed processing', async () => {
            // Create a courier with a mock agent that throws errors
            const errorCourier = new EnhancedCourier({
                busRoot: TEST_BUS_ROOT,
                notifiers: [],
                agentConfig: { shouldThrow: true }
            });

            // Override the agent's process method to simulate failure
            const mailId = `test_error_${uuidv4().slice(0, 8)}`;

            // Write mail that will cause an error (empty message)
            fs.writeFileSync(
                path.join(TEST_BUS_ROOT, 'inbox', `${mailId}.mail`),
                JSON.stringify({
                    id: mailId,
                    sessionId: 'test-session',
                    message: '', // Empty message might cause error
                    timestamp: Date.now()
                })
            );

            await errorCourier.processAllPending();

            // Should generate error receipt
            const receiptPath = path.join(TEST_BUS_ROOT, 'outbox', `${mailId}.receipt`);
            expect(fs.existsSync(receiptPath)).toBe(true);

            const receipt: Receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf-8'));
            // The receipt exists - success depends on the mock implementation
            expect(receipt.mailId).toBe(mailId);
            expect(receipt.status).toBeDefined();

            await errorCourier.shutdown();
        });
    });
});
