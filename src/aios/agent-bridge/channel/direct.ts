/**
 * Direct Channel - WebSocket-based Direct Connection for DevTools
 *
 * Provides a low-latency (<100ms) direct communication channel between
 * DevTools SDK and AIOS kernel, bypassing LLM for local operations.
 *
 * Protocol: JSON-RPC 2.0 style with methods:
 * - vfs.read: Read from VFS path
 * - vfs.write: Write to VFS path
 * - vfs.exec: Execute command on VFS path
 * - simulate: Run TML simulation locally
 * - render: Render TML to ANSI
 * - metrics.all: Get all system metrics
 */

import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage } from 'http';
import { produce } from 'immer';
import { z } from 'zod';
import { simulateTML, renderTML, type RenderResult } from '../../tml/pipeline';
import { getVFSDispatcher } from '../../kernel/vfs/dispatcher';
import type { ISession } from '../../protocol/core';
import type { DryRunReport } from '../../protocol/core';
import {
  DirectChannelRequestSchema,
  type DirectChannelRequest,
  type DirectChannelResponse,
  DirectChannelMethodSchema
} from '../../protocol/schemas';
import { createLogger } from '../../../lib/logger';

const logger = createLogger('direct-channel');

// ==========================================
// Protocol Types (JSON-RPC 2.0 style)
// ==========================================

// ... (existing interfaces can be kept or replaced by z.infer types)

export type DirectChannelMethod = z.infer<typeof DirectChannelMethodSchema>;

export interface DirectChannelConfig {
    /** Port to listen on (0 = random available) */
    port?: number;
    /** Host to bind to */
    host?: string;
    /** Enable debug logging */
    debug?: boolean;
    /** Ping interval in milliseconds */
    pingIntervalMs?: number;
    /** Pong timeout in milliseconds */
    pongTimeoutMs?: number;
}

export interface DirectChannelStats {
    /** Total requests processed */
    totalRequests: number;
    /** Failed requests */
    failedRequests: number;
    /** Average latency in milliseconds */
    averageLatencyMs: number;
    /** Connected clients count */
    connectedClients: number;
    /** Server start time */
    startedAt: number;
}

// ==========================================
// Error Codes
// ==========================================

export const DirectChannelErrorCode = {
    PARSE_ERROR: -32700,
    INVALID_REQUEST: -32600,
    METHOD_NOT_FOUND: -32601,
    INVALID_PARAMS: -32602,
    INTERNAL_ERROR: -32603,
    VFS_ERROR: -32000,
    SIMULATION_ERROR: -32001,
    RENDER_ERROR: -32002,
    UNAUTHORIZED: -32003,
} as const;

// ==========================================
// Direct Channel Server
// ==========================================

interface ClientConnection {
    ws: WebSocket;
    id: string;
    connectedAt: number;
    lastActivity: number;
    requestCount: number;
}

/**
 * Direct Channel Server - WebSocket server for handling DevTools requests
 *
 * Provides local execution of TML simulation and VFS operations without
 * going through the LLM pipeline, achieving <100ms latency.
 */
export class DirectChannelServer {
    private wss: WebSocketServer | null = null;
    private clients: Map<WebSocket, ClientConnection> = new Map();
    private config: Required<DirectChannelConfig>;
    private initialized = false;
    private pingInterval: NodeJS.Timeout | null = null;
    private requestLatencies: number[] = [];
    private latencyIndex = 0;
    private readonly MAX_LATENCIES = 1000;
    private startTime = 0;

    // Default configuration
    private static readonly DEFAULT_CONFIG: Required<DirectChannelConfig> = {
        port: 0,
        host: 'localhost',
        debug: false,
        pingIntervalMs: 30000,
        pongTimeoutMs: 10000,
    };

    constructor(config: DirectChannelConfig = {}) {
        this.config = { ...DirectChannelServer.DEFAULT_CONFIG, ...config };
    }

    /**
     * Initialize the Direct Channel server.
     * Starts the WebSocket server and begins accepting connections.
     */
    async initialize(): Promise<void> {
        if (this.initialized) {
            throw new Error('DirectChannelServer already initialized');
        }

        return new Promise((resolve, reject) => {
            this.wss = new WebSocketServer({
                host: this.config.host,
                port: this.config.port,
            });

            this.wss.on('listening', () => {
                const address = this.wss?.address();
                if (address && typeof address === 'object') {
                    this.config.port = address.port;
                }
                this.initialized = true;
                this.startTime = Date.now();
                this.startPingInterval();
                this.log('Direct Channel server listening on port', this.config.port);
                resolve();
            });

            this.wss.on('error', (error) => {
                this.log('Server error:', error);
                reject(error);
            });

            this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
                this.handleConnection(ws, req);
            });
        });
    }

    /**
     * Get the port the server is listening on.
     */
    getPort(): number {
        this.ensureInitialized();
        return this.config.port;
    }

    /**
     * Get the WebSocket URL for connecting clients.
     */
    getUrl(): string {
        this.ensureInitialized();
        return `ws://${this.config.host}:${this.config.port}`;
    }

    /**
     * Get server statistics.
     */
    getStats(): DirectChannelStats {
        this.ensureInitialized();

        const totalRequests = this.requestLatencies.length;
        const averageLatencyMs = totalRequests > 0
            ? this.requestLatencies.reduce((a, b) => a + b, 0) / totalRequests
            : 0;

        return {
            totalRequests,
            failedRequests: this.requestLatencies.filter(l => l < 0).length,
            averageLatencyMs: Math.round(averageLatencyMs * 100) / 100,
            connectedClients: this.clients.size,
            startedAt: this.startTime,
        };
    }

    /**
     * Check if the server is initialized and running.
     */
    isRunning(): boolean {
        return this.initialized && this.wss !== null;
    }

    /**
     * Dispose of resources and close all connections.
     */
    async dispose(): Promise<void> {
        this.log('Disposing Direct Channel server...');

        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }

        // Close all client connections
        this.clients.forEach((client) => {
            client.ws.terminate();
        });
        this.clients.clear();

        // Close the server
        if (this.wss) {
            return new Promise((resolve) => {
                this.wss?.close(() => {
                    this.wss = null;
                    this.initialized = false;
                    this.log('Server closed');
                    resolve();
                });
            });
        }

        this.initialized = false;
    }

    // ==========================================
    // Private Methods
    // ==========================================

    private ensureInitialized(): void {
        if (!this.initialized || !this.wss) {
            throw new Error('DirectChannelServer not initialized. Call initialize() first.');
        }
    }

    private log(message: string, ...args: unknown[]): void {
        logger.debug({ args }, message);
    }

    private handleConnection(ws: WebSocket, _req: IncomingMessage): void {
        const clientId = `client_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

        const client: ClientConnection = {
            ws,
            id: clientId,
            connectedAt: Date.now(),
            lastActivity: Date.now(),
            requestCount: 0,
        };

        this.clients.set(ws, client);
        logger.info({ clientId, totalClients: this.clients.size }, 'Client connected');

        // Send welcome message
        this.sendSafe(ws, {
            type: 'connected',
            clientId,
            serverTime: Date.now(),
            methods: ['vfs.read', 'vfs.write', 'vfs.exec', 'simulate', 'render', 'metrics.all'],
        });

        // Handle incoming messages
        ws.on('message', (data: Buffer) => {
            this.handleMessage(ws, data, client);
        });

        // Handle close
        ws.on('close', () => {
            this.handleDisconnect(ws);
        });

        // Handle errors
        ws.on('error', (error) => {
            logger.error({ clientId, error }, 'Client connection error');
            this.handleDisconnect(ws);
        });

        // Set up pong handler for keepalive
        ws.on('pong', () => {
            (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
        });
    }

    private handleMessage(ws: WebSocket, data: Buffer, client: ClientConnection): void {
        const startTime = Date.now();
        client.lastActivity = startTime;
        client.requestCount++;

        let rawData: string;
        try {
            rawData = data.toString();
        } catch (err) {
            logger.error({ err }, 'Failed to convert buffer to string');
            this.sendError(ws, '', DirectChannelErrorCode.PARSE_ERROR, 'Parse error: Encoding error');
            return;
        }

        const parseResult = DirectChannelRequestSchema.safeParse(JSON.parse(rawData));

        if (!parseResult.success) {
            logger.warn({ 
                clientId: client.id, 
                errors: parseResult.error.format() 
            }, 'Invalid protocol request received');
            
            this.sendError(
                ws, 
                '', 
                DirectChannelErrorCode.INVALID_REQUEST, 
                `Invalid request: ${parseResult.error.message}`
            );
            return;
        }

        const request = parseResult.data;

        // Process the request
        this.processRequest(ws, request as any, startTime).catch((error) => {
            logger.error({ error, requestId: request.id, clientId: client.id }, 'Error processing request');
            this.sendError(ws, request.id, DirectChannelErrorCode.INTERNAL_ERROR,
                error instanceof Error ? error.message : 'Internal error');
        });
    }

    private async processRequest(
        ws: WebSocket,
        request: DirectChannelRequest,
        startTime: number
    ): Promise<void> {
        const { id, method, params = {}, session = {} } = request;

        this.log(`Processing ${method} (id: ${id})`);

        let result: unknown;

        try {
            switch (method) {
                case 'vfs.read':
                    result = await this.handleVFSRead(params, session);
                    break;
                case 'vfs.write':
                    result = await this.handleVFSWrite(params, session);
                    break;
                case 'vfs.exec':
                    result = await this.handleVFSExec(params, session);
                    break;
                case 'simulate':
                    result = this.handleSimulate(params);
                    break;
                case 'render':
                    result = this.handleRender(params);
                    break;
                case 'metrics.all':
                    result = this.handleMetricsAll();
                    break;
                default:
                    this.sendError(ws, id, DirectChannelErrorCode.METHOD_NOT_FOUND,
                        `Method not found: ${method}`);
                    return;
            }

            const latencyMs = Date.now() - startTime;

            // Circular buffer for O(1) insertion
            if (this.requestLatencies.length < this.MAX_LATENCIES) {
                this.requestLatencies.push(latencyMs);
            } else {
                this.requestLatencies[this.latencyIndex] = latencyMs;
                this.latencyIndex = (this.latencyIndex + 1) % this.MAX_LATENCIES;
            }

            const response: DirectChannelResponse = {
                id,
                result,
                timestamp: Date.now(),
                latencyMs,
            };

            this.sendSafe(ws, response);
            this.log(`${method} completed in ${latencyMs}ms`);

        } catch (error) {
            const latencyMs = Date.now() - startTime;
            this.requestLatencies.push(-1); // Mark as failed

            this.log(`${method} failed after ${latencyMs}ms:`, error);

            let code: number = DirectChannelErrorCode.INTERNAL_ERROR;
            let message = error instanceof Error ? error.message : 'Internal error';

            // Map specific errors to codes
            if (method.startsWith('vfs.')) {
                code = DirectChannelErrorCode.VFS_ERROR;
            } else if (method === 'simulate') {
                code = DirectChannelErrorCode.SIMULATION_ERROR;
            } else if (method === 'render') {
                code = DirectChannelErrorCode.RENDER_ERROR;
            }

            this.sendError(ws, id, code, message);
        }
    }

    private handleDisconnect(ws: WebSocket): void {
        const client = this.clients.get(ws);
        if (client) {
            this.log(`Client disconnected: ${client.id} (requests: ${client.requestCount})`);
            this.clients.delete(ws);
        }

        if (ws.readyState !== WebSocket.CLOSED && ws.readyState !== WebSocket.CLOSING) {
            ws.terminate();
        }
    }

    // ==========================================
    // Method Handlers
    // ==========================================

    private validateVFSPath(path: string): void {
        if (!path.startsWith('/')) {
            throw new Error('VFS path must be absolute (start with /)');
        }
        if (path.includes('..')) {
            throw new Error('VFS path cannot contain parent directory references');
        }
    }

    private async handleVFSRead(
        params: Record<string, unknown>,
        sessionContext: Partial<ISession>
    ): Promise<unknown> {
        const path = params.path as string;
        if (!path) {
            throw new Error('Missing required parameter: path');
        }

        this.validateVFSPath(path);

        const dispatcher = getVFSDispatcher();
        const session = this.createSession(sessionContext);

        const response = await dispatcher.read(path, session);

        if (!response.success) {
            throw new Error(response.error || 'VFS read failed');
        }

        return response.data;
    }

    private async handleVFSWrite(
        params: Record<string, unknown>,
        sessionContext: Partial<ISession>
    ): Promise<unknown> {
        const path = params.path as string;
        const data = params.data;

        if (!path) {
            throw new Error('Missing required parameter: path');
        }

        this.validateVFSPath(path);

        const dispatcher = getVFSDispatcher();
        const session = this.createSession(sessionContext);

        const response = await dispatcher.write(path, data, session);

        if (!response.success) {
            throw new Error(response.error || 'VFS write failed');
        }

        return response.data;
    }

    private async handleVFSExec(
        params: Record<string, unknown>,
        sessionContext: Partial<ISession>
    ): Promise<unknown> {
        const path = params.path as string;
        const cmd = params.cmd as string;
        const args = params.args as unknown[] | undefined;

        if (!path) {
            throw new Error('Missing required parameter: path');
        }

        this.validateVFSPath(path);

        const dispatcher = getVFSDispatcher();
        const session = this.createSession(sessionContext);

        const response = await dispatcher.exec(path, cmd, args, session);

        if (!response.success) {
            throw new Error(response.error || 'VFS exec failed');
        }

        return response.data;
    }

    private handleSimulate(params: Record<string, unknown>): DryRunReport {
        const tml = params.tml as string;
        const width = params.width as number | undefined;
        const height = params.height as number | undefined;

        if (!tml) {
            throw new Error('Missing required parameter: tml');
        }

        return simulateTML(tml, { width, height });
    }

    private handleRender(params: Record<string, unknown>): RenderResult {
        const tml = params.tml as string;
        const width = params.width as number | undefined;
        const height = params.height as number | undefined;
        const dryRun = params.dryRun as boolean | undefined;

        if (!tml) {
            throw new Error('Missing required parameter: tml');
        }

        return renderTML(tml, { width, height, dryRun });
    }

    private handleMetricsAll(): Record<string, unknown> {
        const dispatcher = getVFSDispatcher();
        const stats = this.getStats();

        return {
            server: stats,
            vfs: {
                paths: dispatcher.listPaths(),
            },
            timestamp: Date.now(),
        };
    }

    // ==========================================
    // Helpers
    // ==========================================

    private createSession(context: Partial<ISession>): ISession {
        return {
            id: context.id || `direct_${Date.now()}`,
            turnCount: context.turnCount || 0,
            mode: context.mode || { type: 'BOOT' },
            context: context.context || {},
            history: context.history || [],
            metabolism: {
                energy: context.metabolism?.energy ?? 100,
                heat: context.metabolism?.heat ?? 0,
                load: context.metabolism?.load ?? 0,
            },
            ui: context.ui || {
                root: {
                    type: 'box',
                    props: { title: 'Direct Session' },
                    children: []
                },
                focusedId: undefined,
                lastUpdated: Date.now()
            },
        };
    }

    private sendSafe(ws: WebSocket, message: unknown): void {
        try {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify(message));
            }
        } catch (error) {
            this.log('Failed to send message:', error);
        }
    }

    private sendError(ws: WebSocket, id: string, code: number, message: string, data?: unknown): void {
        const response: DirectChannelResponse = {
            id,
            error: { code, message, data },
            timestamp: Date.now(),
            latencyMs: 0,
        };
        this.sendSafe(ws, response);
    }

    private startPingInterval(): void {
        this.pingInterval = setInterval(() => {
            this.clients.forEach((client, ws) => {
                const extendedWs = ws as WebSocket & { isAlive?: boolean };

                if (extendedWs.isAlive === false) {
                    this.log(`Terminating inactive client: ${client.id}`);
                    ws.terminate();
                    return;
                }

                extendedWs.isAlive = false;
                ws.ping();
            });
        }, this.config.pingIntervalMs);
    }
}

// ==========================================
// Direct Channel Client
// ==========================================

export interface DirectChannelClientConfig {
    /** WebSocket URL to connect to */
    url: string;
    /** Enable debug logging */
    debug?: boolean;
    /** Reconnect interval in milliseconds */
    reconnectIntervalMs?: number;
    /** Maximum reconnection attempts (0 = unlimited) */
    maxReconnectAttempts?: number;
    /** Request timeout in milliseconds */
    requestTimeoutMs?: number;
}

interface PendingRequest {
    resolve: (value: DirectChannelResponse) => void;
    reject: (reason: Error) => void;
    timeout: NodeJS.Timeout;
}

/**
 * Direct Channel Client - WebSocket client for connecting to Direct Channel Server
 *
 * Provides automatic reconnection, request/response correlation, and type-safe
 * methods for all Direct Channel operations.
 */
export class DirectChannelClient {
    private ws: WebSocket | null = null;
    private config: Required<DirectChannelClientConfig>;
    private pendingRequests: Map<string, PendingRequest> = new Map();
    private reconnectAttempts = 0;
    private reconnectTimer: NodeJS.Timeout | null = null;
    private connected = false;
    private messageQueue: string[] = [];
    private eventHandlers: Map<string, ((data: unknown) => void)[]> = new Map();
    private connectingPromise: Promise<void> | null = null;

    // Default configuration
    private static readonly DEFAULT_CONFIG: Required<DirectChannelClientConfig> = {
        url: 'ws://localhost:0',
        debug: false,
        reconnectIntervalMs: 5000,
        maxReconnectAttempts: 0,
        requestTimeoutMs: 10000,
    };

    constructor(config: DirectChannelClientConfig) {
        this.config = { ...DirectChannelClient.DEFAULT_CONFIG, ...config };
    }

    /**
     * Connect to the Direct Channel server.
     * Automatically handles reconnection if connection fails.
     */
    async connect(): Promise<void> {
        if (this.connected && this.ws?.readyState === WebSocket.OPEN) {
            return;
        }

        // If already connecting, wait for that attempt to complete
        if (this.connectingPromise) {
            return this.connectingPromise;
        }

        this.connectingPromise = this.doConnect();
        try {
            await this.connectingPromise;
        } finally {
            this.connectingPromise = null;
        }
    }

    private doConnect(): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                const WebSocketImpl = require('ws');
                this.ws = new WebSocketImpl(this.config.url);

                const timeout = setTimeout(() => {
                    reject(new Error('Connection timeout'));
                }, this.config.requestTimeoutMs);

                this.ws!.on('open', () => {
                    clearTimeout(timeout);
                    this.connected = true;
                    this.reconnectAttempts = 0;
                    this.log('Connected to Direct Channel server');

                    // Flush queued messages
                    while (this.messageQueue.length > 0) {
                        const msg = this.messageQueue.shift();
                        if (msg) this.sendRaw(msg);
                    }

                    this.emit('connected', undefined);
                    resolve();
                });

                this.ws!.on('message', (data: Buffer) => {
                    this.handleMessage(data.toString());
                });

                this.ws!.on('close', () => {
                    this.log('Connection closed');
                    this.handleDisconnect();
                });

                this.ws!.on('error', (error: Error) => {
                    clearTimeout(timeout);
                    this.log('Connection error:', error);
                    reject(error);
                });

            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Disconnect from the server.
     */
    disconnect(): void {
        this.log('Disconnecting...');

        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }

        // Reject all pending requests
        this.pendingRequests.forEach((req) => {
            req.reject(new Error('Client disconnected'));
            clearTimeout(req.timeout);
        });
        this.pendingRequests.clear();

        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }

        this.connected = false;
        this.emit('disconnected', undefined);
    }

    /**
     * Check if client is connected.
     */
    isConnected(): boolean {
        return this.connected && this.ws?.readyState === WebSocket.OPEN;
    }

    // ==========================================
    // VFS Operations
    // ==========================================

    /**
     * Read from a VFS path.
     */
    async vfsRead<T = unknown>(path: string, session?: Partial<ISession>): Promise<T> {
        const response = await this.request('vfs.read', { path, session });
        return response.result as T;
    }

    /**
     * Write to a VFS path.
     */
    async vfsWrite<T = unknown>(path: string, data: unknown, session?: Partial<ISession>): Promise<T> {
        const response = await this.request('vfs.write', { path, data, session });
        return response.result as T;
    }

    /**
     * Execute a command on a VFS path.
     */
    async vfsExec<T = unknown>(
        path: string,
        cmd: string,
        args?: unknown[],
        session?: Partial<ISession>
    ): Promise<T> {
        const response = await this.request('vfs.exec', { path, cmd, args, session });
        return response.result as T;
    }

    // ==========================================
    // TML Operations
    // ==========================================

    /**
     * Simulate TML rendering (dry-run).
     * Returns in <100ms by bypassing LLM.
     */
    async simulate(tml: string, options?: { width?: number; height?: number }): Promise<DryRunReport> {
        const response = await this.request('simulate', {
            tml,
            width: options?.width,
            height: options?.height,
        });
        return response.result as DryRunReport;
    }

    /**
     * Render TML to ANSI.
     */
    async render(
        tml: string,
        options?: { width?: number; height?: number; dryRun?: boolean }
    ): Promise<RenderResult> {
        const response = await this.request('render', {
            tml,
            width: options?.width,
            height: options?.height,
            dryRun: options?.dryRun,
        });
        return response.result as RenderResult;
    }

    // ==========================================
    // Metrics
    // ==========================================

    /**
     * Get all system metrics.
     */
    async metricsAll(): Promise<{
        server: DirectChannelStats;
        vfs: { paths: string[] };
        timestamp: number;
    }> {
        const response = await this.request('metrics.all', {});
        return response.result as {
            server: DirectChannelStats;
            vfs: { paths: string[] };
            timestamp: number;
        };
    }

    // ==========================================
    // Event Handling
    // ==========================================

    /**
     * Register an event handler.
     */
    on(event: 'connected' | 'disconnected' | 'error', handler: (data: unknown) => void): void {
        if (!this.eventHandlers.has(event)) {
            this.eventHandlers.set(event, []);
        }
        this.eventHandlers.get(event)!.push(handler);
    }

    /**
     * Remove an event handler.
     */
    off(event: 'connected' | 'disconnected' | 'error', handler: (data: unknown) => void): void {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            const index = handlers.indexOf(handler);
            if (index > -1) {
                handlers.splice(index, 1);
            }
        }
    }

    // ==========================================
    // Private Methods
    // ==========================================

    private log(message: string, ...args: unknown[]): void {
        logger.debug({ args }, `[Client] ${message}`);
    }

    private async request(method: DirectChannelMethod, params: Record<string, unknown>): Promise<DirectChannelResponse> {
        if (!this.isConnected()) {
            // Try to connect if not connected
            await this.connect();
        }

        const id = `req_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                this.pendingRequests.delete(id);
                reject(new Error(`Request timeout after ${this.config.requestTimeoutMs}ms`));
            }, this.config.requestTimeoutMs);

            this.pendingRequests.set(id, { resolve, reject, timeout });

            const request: DirectChannelRequest = {
                id,
                method,
                params,
            };

            this.sendRaw(JSON.stringify(request));
        });
    }

    private sendRaw(message: string): void {
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(message);
        } else {
            this.messageQueue.push(message);
        }
    }

    private handleMessage(data: string): void {
        try {
            const response = JSON.parse(data) as DirectChannelResponse;

            // Handle server-initiated messages (welcome, errors without id)
            if (!response.id) {
                if ('type' in response && (response as unknown as { type: string }).type === 'connected') {
                    this.log('Received welcome message from server');
                }
                return;
            }

            // Handle responses to pending requests
            const pending = this.pendingRequests.get(response.id);
            if (pending) {
                clearTimeout(pending.timeout);
                this.pendingRequests.delete(response.id);

                if (response.error) {
                    pending.reject(new Error(`[${response.error.code}] ${response.error.message}`));
                } else {
                    pending.resolve(response);
                }
            }
        } catch (error) {
            this.log('Failed to parse message:', error);
        }
    }

    private handleDisconnect(): void {
        this.connected = false;

        // Reject pending requests
        this.pendingRequests.forEach((req) => {
            req.reject(new Error('Connection lost'));
            clearTimeout(req.timeout);
        });
        this.pendingRequests.clear();

        this.emit('disconnected', undefined);

        // Attempt reconnection
        if (this.config.maxReconnectAttempts === 0 || this.reconnectAttempts < this.config.maxReconnectAttempts) {
            this.reconnectAttempts++;
            logger.info({ attempt: this.reconnectAttempts }, 'Reconnecting to Direct Channel server');

            this.reconnectTimer = setTimeout(() => {
                this.connect().catch(() => {
                    // Reconnection failed, will retry
                });
            }, this.config.reconnectIntervalMs);
        }
    }

    private emit(event: string, data: unknown): void {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    logger.error({ event, error }, 'Error in event handler');
                }
            });
        }
    }
}

// ==========================================
// Singleton Instance (for server)
// ==========================================

let globalServer: DirectChannelServer | null = null;

/**
 * Get or create the global Direct Channel server instance.
 */
export function getDirectChannelServer(config?: DirectChannelConfig): DirectChannelServer {
    if (!globalServer) {
        globalServer = new DirectChannelServer(config);
    }
    return globalServer;
}

/**
 * Reset the global Direct Channel server instance.
 */
export function resetDirectChannelServer(): void {
    globalServer = null;
}
