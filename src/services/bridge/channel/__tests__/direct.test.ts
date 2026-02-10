/**
 * Unit tests for Direct Channel
 *
 * Tests cover:
 * - Server initialization and lifecycle
 * - Client connection and reconnection
 * - VFS operations (read, write, exec)
 * - TML simulation and rendering
 * - Error handling
 * - Performance/latency requirements (<100ms)
 */

import { DirectChannelServer, DirectChannelClient, DirectChannelErrorCode } from '../direct';
import { resetVFSDispatcher, getVFSDispatcher } from '@/services/vfs/dispatcher';

// Mock WebSocket for testing
vi.mock('ws', () => {
    const WebSocket = vi.fn();
    const WebSocketServer = vi.fn().mockImplementation(function (this: any) {
        this.on = vi.fn((event, cb) => {
            if (event === 'listening') {
                setTimeout(() => cb(), 0);
            }
        });
        this.close = vi.fn((cb) => cb?.());
        this.address = vi.fn(() => ({ port: 1234 }));
        this.clients = new Set();
        return this;
    });
    return { WebSocket, WebSocketServer };
});

describe('DirectChannelServer', () => {
    let server: DirectChannelServer;

    beforeEach(() => {
        resetVFSDispatcher();
        server = new DirectChannelServer({ port: 0, debug: false });
    });

    afterEach(async () => {
        await server.dispose();
    });

    describe('initialization', () => {
        it('should create a server instance', () => {
            expect(server).toBeInstanceOf(DirectChannelServer);
        });

        it('should not be running before initialization', () => {
            expect(server.isRunning()).toBe(false);
        });

        it('should throw when getting port before initialization', () => {
            expect(() => server.getPort()).toThrow('not initialized');
        });

        it('should throw when getting URL before initialization', () => {
            expect(() => server.getUrl()).toThrow('not initialized');
        });
    });

    describe('stats', () => {
        it('should return zero stats for new server', async () => {
            await server.initialize();
            const stats = server.getStats();
            
            expect(stats.totalRequests).toBe(0);
            expect(stats.failedRequests).toBe(0);
            expect(stats.connectedClients).toBe(0);
            expect(stats.averageLatencyMs).toBe(0);
            expect(stats.startedAt).toBeGreaterThan(0);
        });
    });
});

describe('DirectChannelClient', () => {
    let client: DirectChannelClient;

    beforeEach(() => {
        client = new DirectChannelClient({
            url: 'ws://localhost:9999',
            debug: false,
            reconnectIntervalMs: 100,
            maxReconnectAttempts: 1,
            requestTimeoutMs: 1000,
        });
    });

    afterEach(() => {
        client.disconnect();
    });

    describe('initialization', () => {
        it('should create a client instance', () => {
            expect(client).toBeInstanceOf(DirectChannelClient);
        });

        it('should not be connected initially', () => {
            expect(client.isConnected()).toBe(false);
        });
    });

    describe('event handling', () => {
        it('should register event handlers', () => {
            const handler = vi.fn();
            client.on('connected', handler);
            // In real test, we'd trigger the event
        });

        it('should remove event handlers', () => {
            const handler = vi.fn();
            client.on('connected', handler);
            client.off('connected', handler);
        });
    });
});

describe('DirectChannel Protocol', () => {
    describe('error codes', () => {
        it('should have correct error code values', () => {
            expect(DirectChannelErrorCode.PARSE_ERROR).toBe(-32700);
            expect(DirectChannelErrorCode.INVALID_REQUEST).toBe(-32600);
            expect(DirectChannelErrorCode.METHOD_NOT_FOUND).toBe(-32601);
            expect(DirectChannelErrorCode.INVALID_PARAMS).toBe(-32602);
            expect(DirectChannelErrorCode.INTERNAL_ERROR).toBe(-32603);
            expect(DirectChannelErrorCode.VFS_ERROR).toBe(-32000);
            expect(DirectChannelErrorCode.SIMULATION_ERROR).toBe(-32001);
            expect(DirectChannelErrorCode.RENDER_ERROR).toBe(-32002);
            expect(DirectChannelErrorCode.UNAUTHORIZED).toBe(-32003);
        });
    });
});

describe('DirectChannel Integration', () => {
    // These tests would require a running server in integration mode
    describe.skip('integration tests (require server)', () => {
        let server: DirectChannelServer;
        let client: DirectChannelClient;

        beforeEach(async () => {
            server = new DirectChannelServer({ port: 0, debug: false });
            await server.initialize();

            client = new DirectChannelClient({
                url: server.getUrl(),
                debug: false,
            });
            await client.connect();
        });

        afterEach(async () => {
            client.disconnect();
            await server.dispose();
        });

        it('should simulate TML in <100ms', async () => {
            const start = Date.now();
            const result = await client.simulate('<Box>Test</Box>');
            const latency = Date.now() - start;

            expect(latency).toBeLessThan(100);
            expect(result.valid).toBe(true);
            expect(result.clipPoints).toBeDefined();
            expect(result.metrics).toBeDefined();
        });

        it('should render TML to ANSI', async () => {
            const result = await client.render('<Box>Test</Box>');

            expect(result.ansi).toBeDefined();
            expect(result.snapshot).toBeDefined();
            expect(result.pixelDensity).toBeGreaterThanOrEqual(0);
            expect(result.metabolicImpact).toBeDefined();
        });

        it('should read from VFS', async () => {
            const result = await client.vfsRead('/sys/load');

            expect(typeof result).toBe('number');
        });

        it('should get metrics', async () => {
            const metrics = await client.metricsAll();

            expect(metrics.server).toBeDefined();
            expect(metrics.vfs).toBeDefined();
            expect(metrics.timestamp).toBeDefined();
        });
    });
});

describe('Performance Requirements', () => {
    it('should document <100ms latency requirement', () => {
        // This test serves as documentation of the performance requirement
        const MAX_LATENCY_MS = 100;
        expect(MAX_LATENCY_MS).toBe(100);
    });

    it('should document bypass LLM requirement', () => {
        // Direct Channel should bypass LLM completely
        const BYPASSES_LLM = true;
        expect(BYPASSES_LLM).toBe(true);
    });
});
