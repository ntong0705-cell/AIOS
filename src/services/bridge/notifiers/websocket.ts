import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage } from 'http';
import type { Receipt } from '@/services/kernel/courier';
import type { NotificationEvent, NotificationType } from '../types';
import type { INotifier } from './base';

/**
 * WebSocket client connection info
 */
interface ClientInfo {
    ws: WebSocket;
    mailId: string | null;
    sessionId: string | null;
    connectedAt: number;
}

/**
 * WebSocket message types
 */
interface WSMessage {
    type: 'subscribe' | 'unsubscribe' | 'ping' | 'pong';
    mailId?: string;
    sessionId?: string;
}

/**
 * WebSocketNotifier - A notifier that uses WebSocket for real-time notification delivery.
 *
 * This notifier creates a WebSocket server that clients can connect to.
 * Clients can subscribe to specific mailIds or sessionIds to receive notifications.
 *
 * Connection URL: `ws://localhost:PORT?mailId=xxx&sessionId=yyy`
 *
 * Protocol:
 * - Clients can send JSON messages: { type: 'subscribe', mailId: 'xxx' }
 * - Server sends notifications: { type: 'receipt_ready', receipt: {...} }
 * - Ping/pong for keepalive
 */
export class WebSocketNotifier implements INotifier {
    readonly type = 'websocket';

    private wss: WebSocketServer | null = null;
    private clients: Map<WebSocket, ClientInfo> = new Map();
    private mailIdIndex: Map<string, Set<WebSocket>> = new Map();
    private sessionIdIndex: Map<string, Set<WebSocket>> = new Map();
    private port: number = 0;
    private initialized = false;
    private pingInterval: NodeJS.Timeout | null = null;
    private readonly PING_INTERVAL_MS = 30000;
    private readonly PONG_TIMEOUT_MS = 10000;

    /**
     * Initialize the WebSocket server.
     */
    async initialize(config: Record<string, unknown>): Promise<void> {
        this.port = (config.port as number) || 0; // 0 = random available port
        const host = (config.host as string) || 'localhost';

        return new Promise((resolve, reject) => {
            this.wss = new WebSocketServer({
                host,
                port: this.port,
                // Handle query params during connection
                verifyClient: (info, cb) => {
                    // Parse query params from URL
                    const url = new URL(info.req.url || '/', `http://${host}`);
                    const mailId = url.searchParams.get('mailId');
                    const sessionId = url.searchParams.get('sessionId');

                    // Attach to request for later use
                    (info.req as IncomingMessage & { mailId?: string; sessionId?: string }).mailId = mailId || undefined;
                    (info.req as IncomingMessage & { mailId?: string; sessionId?: string }).sessionId = sessionId || undefined;

                    cb(true);
                }
            });

            this.wss.on('listening', () => {
                const address = this.wss?.address();
                if (address && typeof address === 'object') {
                    this.port = address.port;
                }
                this.initialized = true;
                this.startPingInterval();
                resolve();
            });

            this.wss.on('error', (error) => {
                reject(error);
            });

            this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
                this.handleConnection(ws, req);
            });
        });
    }

    /**
     * Check if this notifier is supported in the current environment.
     * WebSocket notifier requires Node.js and the 'ws' library.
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
     * Get the port the WebSocket server is listening on.
     * Only valid after initialization.
     */
    getPort(): number {
        this.ensureInitialized();
        return this.port;
    }

    /**
     * Get the WebSocket server URL.
     * Only valid after initialization.
     */
    getUrl(): string {
        this.ensureInitialized();
        return `ws://localhost:${this.port}`;
    }

    /**
     * Send a notification to all clients subscribed to the mailId.
     */
    async notify(mailId: string, receipt: Receipt): Promise<void> {
        this.ensureInitialized();

        const event = {
            type: 'receipt_ready' as NotificationType,
            mailId,
            sessionId: receipt.sessionId,
            receipt,
            timestamp: Date.now()
        };

        const message = JSON.stringify(event);
        const clients = this.mailIdIndex.get(mailId);

        if (clients) {
            clients.forEach(ws => {
                if (ws.readyState === WebSocket.OPEN) {
                    this.sendSafe(ws, message);
                }
            });
        }

        // Also notify clients subscribed to the sessionId
        const sessionClients = this.sessionIdIndex.get(receipt.sessionId);
        if (sessionClients) {
            sessionClients.forEach(ws => {
                if (ws.readyState === WebSocket.OPEN) {
                    this.sendSafe(ws, message);
                }
            });
        }
    }

    /**
     * Broadcast a message to all connected clients.
     */
    broadcast(message: Record<string, unknown>): void {
        this.ensureInitialized();

        const msg = JSON.stringify(message);
        this.clients.forEach((info, ws) => {
            if (ws.readyState === WebSocket.OPEN) {
                this.sendSafe(ws, msg);
            }
        });
    }

    /**
     * Get the number of connected clients.
     */
    getClientCount(): number {
        return this.clients.size;
    }

    /**
     * Get clients subscribed to a specific mailId.
     */
    getSubscribers(mailId: string): number {
        return this.mailIdIndex.get(mailId)?.size || 0;
    }

    /**
     * Clean up resources and close all connections.
     */
    async dispose(): Promise<void> {
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }

        // Close all client connections
        this.clients.forEach((info, ws) => {
            ws.terminate();
        });
        this.clients.clear();
        this.mailIdIndex.clear();
        this.sessionIdIndex.clear();

        // Close the server
        if (this.wss) {
            return new Promise((resolve) => {
                this.wss?.close(() => {
                    this.wss = null;
                    this.initialized = false;
                    resolve();
                });
            });
        }

        this.initialized = false;
    }

    private ensureInitialized(): void {
        if (!this.initialized || !this.wss) {
            throw new Error('WebSocketNotifier not initialized. Call initialize() first.');
        }
    }

    private handleConnection(ws: WebSocket, req: IncomingMessage): void {
        const extendedReq = req as IncomingMessage & { mailId?: string; sessionId?: string };
        const mailId = extendedReq.mailId || null;
        const sessionId = extendedReq.sessionId || null;

        const clientInfo: ClientInfo = {
            ws,
            mailId,
            sessionId,
            connectedAt: Date.now()
        };

        this.clients.set(ws, clientInfo);

        // Subscribe to mailId if provided in query params
        if (mailId) {
            this.subscribeToMailId(ws, mailId);
        }

        // Subscribe to sessionId if provided in query params
        if (sessionId) {
            this.subscribeToSessionId(ws, sessionId);
        }

        // Send welcome message
        this.sendSafe(ws, JSON.stringify({
            type: 'connected',
            mailId,
            sessionId,
            timestamp: Date.now()
        }));

        // Handle incoming messages
        ws.on('message', (data: Buffer) => {
            this.handleMessage(ws, data);
        });

        // Handle close
        ws.on('close', () => {
            this.handleDisconnect(ws);
        });

        // Handle errors
        ws.on('error', (error) => {
            console.error('[WebSocketNotifier] Client error:', error);
            this.handleDisconnect(ws);
        });

        // Set up pong handler for keepalive
        ws.on('pong', () => {
            (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
        });
    }

    private handleMessage(ws: WebSocket, data: Buffer): void {
        try {
            const message: WSMessage = JSON.parse(data.toString());

            switch (message.type) {
                case 'subscribe':
                    if (message.mailId) {
                        this.subscribeToMailId(ws, message.mailId);
                    }
                    if (message.sessionId) {
                        this.subscribeToSessionId(ws, message.sessionId);
                    }
                    this.sendSafe(ws, JSON.stringify({
                        type: 'subscribed',
                        mailId: message.mailId,
                        sessionId: message.sessionId
                    }));
                    break;

                case 'unsubscribe':
                    if (message.mailId) {
                        this.unsubscribeFromMailId(ws, message.mailId);
                    }
                    if (message.sessionId) {
                        this.unsubscribeFromSessionId(ws, message.sessionId);
                    }
                    this.sendSafe(ws, JSON.stringify({
                        type: 'unsubscribed',
                        mailId: message.mailId,
                        sessionId: message.sessionId
                    }));
                    break;

                case 'ping':
                    this.sendSafe(ws, JSON.stringify({ type: 'pong' }));
                    break;

                default:
                    this.sendSafe(ws, JSON.stringify({
                        type: 'error',
                        message: `Unknown message type: ${message.type}`
                    }));
            }
        } catch (error) {
            this.sendSafe(ws, JSON.stringify({
                type: 'error',
                message: 'Invalid JSON message'
            }));
        }
    }

    private handleDisconnect(ws: WebSocket): void {
        const clientInfo = this.clients.get(ws);

        if (clientInfo) {
            // Unsubscribe from mailId
            if (clientInfo.mailId) {
                this.unsubscribeFromMailId(ws, clientInfo.mailId);
            }

            // Unsubscribe from sessionId
            if (clientInfo.sessionId) {
                this.unsubscribeFromSessionId(ws, clientInfo.sessionId);
            }

            this.clients.delete(ws);
        }

        // Close the socket if not already closed
        if (ws.readyState !== WebSocket.CLOSED && ws.readyState !== WebSocket.CLOSING) {
            ws.terminate();
        }
    }

    private subscribeToMailId(ws: WebSocket, mailId: string): void {
        if (!this.mailIdIndex.has(mailId)) {
            this.mailIdIndex.set(mailId, new Set());
        }
        this.mailIdIndex.get(mailId)!.add(ws);

        // Update client info
        const clientInfo = this.clients.get(ws);
        if (clientInfo) {
            clientInfo.mailId = mailId;
        }
    }

    private unsubscribeFromMailId(ws: WebSocket, mailId: string): void {
        const clients = this.mailIdIndex.get(mailId);
        if (clients) {
            clients.delete(ws);
            if (clients.size === 0) {
                this.mailIdIndex.delete(mailId);
            }
        }
    }

    private subscribeToSessionId(ws: WebSocket, sessionId: string): void {
        if (!this.sessionIdIndex.has(sessionId)) {
            this.sessionIdIndex.set(sessionId, new Set());
        }
        this.sessionIdIndex.get(sessionId)!.add(ws);

        // Update client info
        const clientInfo = this.clients.get(ws);
        if (clientInfo) {
            clientInfo.sessionId = sessionId;
        }
    }

    private unsubscribeFromSessionId(ws: WebSocket, sessionId: string): void {
        const clients = this.sessionIdIndex.get(sessionId);
        if (clients) {
            clients.delete(ws);
            if (clients.size === 0) {
                this.sessionIdIndex.delete(sessionId);
            }
        }
    }

    private sendSafe(ws: WebSocket, message: string): void {
        try {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(message);
            }
        } catch (error) {
            console.error('[WebSocketNotifier] Failed to send message:', error);
        }
    }

    private startPingInterval(): void {
        this.pingInterval = setInterval(() => {
            this.clients.forEach((info, ws) => {
                const extendedWs = ws as WebSocket & { isAlive?: boolean };

                if (extendedWs.isAlive === false) {
                    ws.terminate();
                    return;
                }

                extendedWs.isAlive = false;
                ws.ping();
            });
        }, this.PING_INTERVAL_MS);
    }
}
