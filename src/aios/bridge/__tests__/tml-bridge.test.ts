/**
 * TML Bridge Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock the TMLAgent and related modules before importing tml-bridge
vi.mock('../../kernel/agent-tml', async () => {
  const mockSession = {
    id: 'test-session-id',
    mode: { type: 'ROOT' as const, view: 'dashboard' as const },
    metabolism: { energy: 100, heat: 0, load: 0 },
    ui: {
      root: { type: 'box' as const, props: {} },
      focusedId: 'root',
      theme: 'dark' as const,
      lastUpdated: Date.now(),
    },
    history: [],
    context: {},
    turnCount: 0,
    tml: {
      type: 'tml' as const,
      content: '<Box>Test</Box>',
      snapshot: 'Test snapshot',
      ansi: '\u001b[32mTest\u001b[0m',
      metadata: {
        pixelDensity: 0.5,
        visualHeat: 25,
        lastUpdated: Date.now(),
      },
    },
  };

  return {
    TMLAgent: vi.fn().mockImplementation(() => ({
      process: vi.fn().mockResolvedValue({
        actions: [{ type: 'RENDER_TML', payload: { tml: '<Box>Test</Box>' } }],
        session: mockSession,
        success: true,
        tmlState: mockSession.tml,
      }),
      processStream: vi.fn().mockImplementation(async function* () {
        // Yield a token event
        yield {
          type: 'llm_token' as const,
          token: '<Box>',
          accumulatedContent: '<Box>',
          timestamp: Date.now(),
        };
        yield {
          type: 'llm_token' as const,
          token: 'Test',
          accumulatedContent: '<Box>Test',
          timestamp: Date.now(),
        };
        yield {
          type: 'llm_token' as const,
          token: '</Box>',
          accumulatedContent: '<Box>Test</Box>',
          timestamp: Date.now(),
        };
        // Yield final event
        yield {
          type: 'final' as const,
          session: mockSession,
          success: true as const,
          finalContent: '<Box>Test</Box>',
          timestamp: Date.now(),
        };
      }),
    })),
    createTMLAgent: vi.fn().mockImplementation(() => ({
      process: vi.fn().mockResolvedValue({
        actions: [{ type: 'RENDER_TML', payload: { tml: '<Box>Test</Box>' } }],
        session: mockSession,
        success: true,
        tmlState: mockSession.tml,
      }),
      processStream: vi.fn().mockImplementation(async function* () {
        yield {
          type: 'llm_token' as const,
          token: '<Box>',
          accumulatedContent: '<Box>',
          timestamp: Date.now(),
        };
        yield {
          type: 'final' as const,
          session: mockSession,
          success: true as const,
          finalContent: '<Box>Test</Box>',
          timestamp: Date.now(),
        };
      }),
    })),
    createTMLSession: vi.fn().mockReturnValue(mockSession),
  };
});

// Import after mock setup
import { TMLBridgeImpl, createTMLBridge } from '../tml-bridge';

describe('TMLBridge', () => {
  let bridge: TMLBridgeImpl;

  beforeEach(() => {
    bridge = new TMLBridgeImpl();
  });

  it('should create new session when sessionId is undefined', async () => {
    const result = await bridge.processTML(undefined, 'Hello');
    expect(result.session.id).toBeDefined();
    expect(result.session).toBeDefined();
  });

  it('should return TML content in result', async () => {
    const result = await bridge.processTML(undefined, 'Hello');
    expect(result.tml).toBeDefined();
    expect(result.snapshot).toBeDefined();
    expect(result.ansi).toBeDefined();
  });

  it('should generate thinking frame in stream', async () => {
    const generator = bridge.processTMLStream(undefined, 'Hello');
    const firstFrame = await generator.next();
    expect(firstFrame.value.type).toBe('thinking');
  });

  it('should generate final frame in stream', async () => {
    const generator = bridge.processTMLStream(undefined, 'Hello');
    const frames: any[] = [];

    for await (const frame of generator) {
      frames.push(frame);
    }

    expect(frames.length).toBeGreaterThan(1);
    expect(frames[frames.length - 1].type).toBe('final');
  });

  it('should maintain session state across calls', async () => {
    const result1 = await bridge.processTML(undefined, 'First message');
    const sessionId = result1.session.id;

    const result2 = await bridge.processTML(sessionId, 'Second message');
    expect(result2.session.id).toBe(sessionId);
  });
});

describe('createTMLBridge', () => {
  it('should create a TMLBridge instance', () => {
    const bridge = createTMLBridge();
    expect(bridge).toBeDefined();
    expect(typeof bridge.processTML).toBe('function');
    expect(typeof bridge.processTMLStream).toBe('function');
  });
});
