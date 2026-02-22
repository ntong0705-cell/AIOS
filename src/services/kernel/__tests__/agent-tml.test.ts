/**
 * TML Agent Tests
 *
 * Tests for the TML Agent implementation including:
 * - Snapshot injection logic
 * - TML response extraction
 * - Full perception loop flow
 * - Streaming support
 */

import type { ISession } from '@/schemas/core';
import type { ITMLState } from '@/schemas/tml';
import { isTMLState } from '@/schemas/tml';
import {
  calculateVisualHeat,
  calculatePixelDensity,
  isHighDensity,
} from '@/schemas/constants';
import {
  TMLAgent,
  createTMLAgent,
  createTMLSession,
  isTMLSession,
  getTMLStateFromSession,
} from '@/services/kernel/agent-tml';
import {
  extractTMLFromResponse,
  extractExecSysFromResponse,
} from '@/services/tml/pipeline';
import {
  injectSnapshot,
  extractSnapshotFromBlock,
  convertTMLMessagesToLLMMessages,
  attachSnapshotToMessage,
  type LLMMessage,
} from '@/services/kernel/snapshot-inject';
import { createPerceptionBlock } from '@/lib/context-utils';
import type { TMLMessage } from '@/schemas/tml';
import { RefRegistry } from '@/services/tml/ref-registry';

// ==========================================
// Snapshot Injection Tests
// ==========================================

describe('Snapshot Injection', () => {
  describe('injectSnapshot', () => {
    it('should return original messages when no snapshot', () => {
      const messages: LLMMessage[] = [
        { role: 'system', content: 'System prompt' },
        { role: 'user', content: 'Hello' },
      ];

      const result = injectSnapshot(messages, undefined);

      expect(result).toEqual(messages);
    });

    it('should inject snapshot at the end (Tail Injection)', () => {
      const messages: LLMMessage[] = [
        { role: 'system', content: 'System prompt' },
        { role: 'user', content: 'Hello' },
      ];
      const snapshot = '┌────────────────────────────┐\n│ Test Snapshot              │';

      const result = injectSnapshot(messages, snapshot);

      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({ role: 'system', content: 'System prompt' });
      expect(result[1]).toEqual({ role: 'user', content: 'Hello' });
      expect(result[2].role).toBe('system');
      expect(result[2].content).toContain('[SNAPSHOT]');
      expect(result[2].content).toContain('Test Snapshot');
      expect(result[2].content).toContain('[/SNAPSHOT]');
    });

    it('should handle messages without system prompt', () => {
      const messages: LLMMessage[] = [
        { role: 'user', content: 'Hello' },
      ];
      const snapshot = 'Test snapshot';

      const result = injectSnapshot(messages, snapshot);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({ role: 'user', content: 'Hello' });
      expect(result[1].role).toBe('system');
      expect(result[1].content).toContain('[SNAPSHOT]');
    });

    it('should format snapshot to 80x40 constraints', () => {
      const messages: LLMMessage[] = [
        { role: 'system', content: 'System' },
      ];
      // Create a snapshot with more than 40 lines and lines longer than 80 chars
      const snapshot = Array(50).fill('A'.repeat(100)).join('\n');

      const result = injectSnapshot(messages, snapshot);

      const injectedContent = result[result.length - 1].content;
      // Extract just the snapshot part
      const snapshotMatch = (injectedContent as string).match(/\[SNAPSHOT\]\n([\s\S]*?)\n\[\/SNAPSHOT\]/);
      expect(snapshotMatch).toBeTruthy();
      
      const snapshotLines = snapshotMatch![1].split('\n');
      expect(snapshotLines.length).toBeLessThanOrEqual(40);

      // Each line should be at most 80 chars (padded)
      for (const line of snapshotLines) {
        expect(line.length).toBe(80);
      }
    });

    it('should not inject diagnostics blocks by default', () => {
      const messages: LLMMessage[] = [
        { role: 'system', content: 'System prompt' },
        { role: 'user', content: 'Hello' },
      ];
      const snapshot = 'Test snapshot';
      const registry = new RefRegistry();
      registry.register('btn_help', { id: 'btn_help', x: 1, y: 1, width: 8, height: 1 });

      const result = injectSnapshot(messages, snapshot, registry);
      const content = String(result[result.length - 1].content);

      expect(content).not.toContain('[ACTIVE_REFS]');
      expect(content).not.toContain('[SYSTEM_CONSOLE]');
    });

    it('should inject diagnostics blocks in debug mode', () => {
      const messages: LLMMessage[] = [
        { role: 'system', content: 'System prompt' },
        { role: 'user', content: 'Hello' },
      ];
      const snapshot = 'Test snapshot';
      const registry = new RefRegistry();
      registry.register('btn_help', { id: 'btn_help', x: 1, y: 1, width: 8, height: 1 });

      const debugSession = {
        id: 's1',
        mode: { type: 'BOOT', debug: true },
        metabolism: { energy: 100, heat: 0, load: 0 },
        ui: { root: { type: 'box', props: {} }, lastUpdated: Date.now() },
        history: [],
        context: {},
        turnCount: 0,
      } as unknown as ISession;

      const result = injectSnapshot(messages, snapshot, registry, debugSession);
      const content = String(result[result.length - 1].content);

      expect(content).toContain('[ACTIVE_REFS]');
    });
  });

  describe('createPerceptionBlock', () => {
    it('should create formatted perception block', () => {
      const snapshot = 'Test snapshot content';
      const turn = 5;

      const block = createPerceptionBlock(snapshot, { turn: turn, includeTimestamp: true });

      expect(block).toContain('[SNAPSHOT]');
      expect(block).toContain('turn=5');
      expect(block).toContain('ts=');
      expect(block).toContain('Test snapshot content');
      expect(block).toContain('[/SNAPSHOT]');
    });

    it('should include timestamp', () => {
      const before = Date.now();
      const block = createPerceptionBlock('test', { turn: 1, includeTimestamp: true });
      const after = Date.now();

      const tsMatch = block.match(/ts=(\d+)/);
      expect(tsMatch).toBeTruthy();
      const ts = parseInt(tsMatch![1], 10);
      expect(ts).toBeGreaterThanOrEqual(before);
      expect(ts).toBeLessThanOrEqual(after);
    });
  });

  describe('extractSnapshotFromBlock', () => {
    it('should extract snapshot from block', () => {
      const block = `[SNAPSHOT] turn=1 ts=1234567890
┌────────────────────────────┐
│ Test content               │
[/SNAPSHOT]`;

      const extracted = extractSnapshotFromBlock(block);

      expect(extracted).toContain('┌────────────────────────────┐');
      expect(extracted).toContain('│ Test content               │');
    });

    it('should return undefined for invalid block', () => {
      const extracted = extractSnapshotFromBlock('Not a snapshot block');
      expect(extracted).toBeUndefined();
    });
  });

  describe('convertTMLMessagesToLLMMessages', () => {
    it('should convert TML messages to LLM format', () => {
      const messages: TMLMessage[] = [
        { role: 'system', content: 'System', timestamp: 1 },
        { role: 'user', content: 'Hello', timestamp: 2 },
        { role: 'assistant', content: 'Hi!', timestamp: 3 },
      ];

      const result = convertTMLMessagesToLLMMessages(messages);

      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({ role: 'system', content: 'System' });
      expect(result[1]).toEqual({ role: 'user', content: 'Hello' });
      expect(result[2]).toEqual({ role: 'assistant', content: 'Hi!' });
    });

    it('should preserve content exactly', () => {
      const messages: TMLMessage[] = [
        { role: 'user', content: 'Special <chars> & "quotes"', timestamp: 1 },
      ];

      const result = convertTMLMessagesToLLMMessages(messages);

      expect(result[0].content).toBe('Special <chars> & "quotes"');
    });
  });

  describe('attachSnapshotToMessage', () => {
    it('should attach snapshot to message', () => {
      const message: TMLMessage = {
        role: 'assistant',
        content: 'Hello',
        timestamp: 1,
      };
      const snapshot = 'Test';

      const result = attachSnapshotToMessage(message, snapshot);

      // Snapshot is formatted (padded to 80 chars)
      expect(result.snapshot).toBe('Test'.padEnd(80));
      expect(result.role).toBe('assistant');
      expect(result.content).toBe('Hello');
    });

    it('should format snapshot when attaching', () => {
      const message: TMLMessage = {
        role: 'assistant',
        content: 'Hello',
        timestamp: 1,
      };
      // Long line that should be truncated
      const snapshot = 'A'.repeat(100);

      const result = attachSnapshotToMessage(message, snapshot);

      expect(result.snapshot!.length).toBeLessThanOrEqual(80);
    });
  });
});

// ==========================================
// TML Response Extraction Tests
// ==========================================

describe('TML Response Extraction', () => {
  describe('extractTMLFromResponse', () => {
    it('should extract Box tags', () => {
      const response = 'Some text\n<Box border="single">Content</Box>\nMore text';

      const result = extractTMLFromResponse(response);

      expect(result).toBe('<Box border="single">Content</Box>');
    });

    it('should extract Stack tags', () => {
      const response = '<Stack dir="row"><Text>Item 1</Text><Text>Item 2</Text></Stack>';

      const result = extractTMLFromResponse(response);

      expect(result).toContain('<Stack');
      expect(result).toContain('</Stack>');
    });

    it('should extract JSON RENDER_TML action', () => {
      const response = '```json\n{"type":"RENDER_TML","payload":{"tml":"<Box>Test</Box>"}}\n```';

      const result = extractTMLFromResponse(response);

      expect(result).toBe('<Box>Test</Box>');
    });

    it('should wrap plain text in Box', () => {
      const response = 'Just some plain text response';

      const result = extractTMLFromResponse(response);

      expect(result).toContain('<Box');
      expect(result).toContain('</Box>');
      expect(result).toContain('Just some plain text response');
    });

    it('should handle empty response', () => {
      const result = extractTMLFromResponse('');

      expect(result).toContain('<Box');
      expect(result).toContain('No response');
    });

    it('should extract self-closing tags', () => {
      const response = '<Box border="single" />';

      const result = extractTMLFromResponse(response);

      expect(result).toBe('<Box border="single" />');
    });

    it('should escape HTML characters in plain text', () => {
      const response = 'Text with <script>alert("xss")</script>';

      const result = extractTMLFromResponse(response);

      expect(result).not.toContain('<script>');
      expect(result).toContain('&lt;script&gt;');
    });
  });

  describe('extractExecSysFromResponse', () => {
    it('should extract EXEC_SYS action', () => {
      const response = '{"type":"EXEC_SYS","payload":{"command":"clear","args":[]}}';

      const result = extractExecSysFromResponse(response);

      expect(result).toEqual({
        type: 'EXEC_SYS',
        payload: { command: 'clear', args: [] },
      });
    });

    it('should return undefined for no EXEC_SYS', () => {
      const response = 'Just some text';

      const result = extractExecSysFromResponse(response);

      expect(result).toBeUndefined();
    });

    it('should return undefined for invalid JSON', () => {
      const response = '{"type":"EXEC_SYS", invalid json}';

      const result = extractExecSysFromResponse(response);

      expect(result).toBeUndefined();
    });
  });
});

// ==========================================
// Visual Heat Calculation Tests
// ==========================================

describe('Visual Heat Calculation', () => {
  describe('calculateVisualHeat', () => {
    it('should calculate visual heat from token count and pixel density', () => {
      const tokenCount = 10;
      const pixelDensity = 0.5;

      const result = calculateVisualHeat(tokenCount, pixelDensity);

      // Expected: (10 * 0.1) + (0.5 * 100 * 0.05) = 1 + 2.5 = 3.5
      expect(result).toBe(3.5);
    });

    it('should return higher heat for more tokens', () => {
      const result1 = calculateVisualHeat(10, 0.5);
      const result2 = calculateVisualHeat(20, 0.5);

      expect(result2).toBeGreaterThan(result1);
    });

    it('should return higher heat for higher pixel density', () => {
      const result1 = calculateVisualHeat(10, 0.3);
      const result2 = calculateVisualHeat(10, 0.8);

      expect(result2).toBeGreaterThan(result1);
    });

    it('should cap heat at MAX_HEAT (100)', () => {
      const result = calculateVisualHeat(1000, 1.0);

      expect(result).toBeLessThanOrEqual(100);
    });
  });

  describe('calculatePixelDensity', () => {
    it('should calculate pixel density from non-space characters', () => {
      // 100 non-space chars in 3200 total cells = ~0.03125
      const result = calculatePixelDensity(100);

      expect(result).toBeGreaterThan(0);
      expect(result).toBeLessThanOrEqual(1);
    });

    it('should return 1.0 for max density', () => {
      // 3200+ non-space chars should cap at 1.0
      const result = calculatePixelDensity(3500);

      expect(result).toBe(1.0);
    });

    it('should return 0 for no content', () => {
      const result = calculatePixelDensity(0);

      expect(result).toBe(0);
    });
  });

  describe('isHighDensity', () => {
    it('should return true for density > 80%', () => {
      expect(isHighDensity(0.81)).toBe(true);
      expect(isHighDensity(0.9)).toBe(true);
      expect(isHighDensity(1.0)).toBe(true);
    });

    it('should return false for density <= 80%', () => {
      expect(isHighDensity(0.8)).toBe(false);
      expect(isHighDensity(0.5)).toBe(false);
      expect(isHighDensity(0.0)).toBe(false);
    });
  });
});

// ==========================================
// TML Session Tests
// ==========================================

describe('TML Session', () => {
  describe('createTMLSession', () => {
    it('should create session with TML state', () => {
      const session = createTMLSession();

      expect(session.id).toBeTruthy();
      expect(session).toHaveProperty('tml');
      expect(isTMLState((session as unknown as Record<string, unknown>).tml)).toBe(true);
    });

    it('should initialize with lastSnapshot', () => {
      const session = createTMLSession();

      expect(session).toHaveProperty('lastSnapshot');
      expect(typeof (session as unknown as Record<string, unknown>).lastSnapshot).toBe('string');
    });

    it('should accept context', () => {
      const session = createTMLSession({ theme: 'light' });

      expect(session.context.theme).toBe('light');
    });
  });

  describe('isTMLSession', () => {
    it('should return true for TML session', () => {
      const session = createTMLSession();

      expect(isTMLSession(session)).toBe(true);
    });

    it('should return false for regular session', () => {
      const session: ISession = {
        id: 'test',
        mode: { type: 'BOOT' },
        metabolism: { energy: 100, heat: 0, load: 0 },
        ui: {
          root: { type: 'box', props: {} },
          lastUpdated: Date.now(),
        },
        history: [],
        context: {},
        turnCount: 0,
      };

      expect(isTMLSession(session)).toBe(false);
    });
  });

  describe('getTMLStateFromSession', () => {
    it('should return TML state if present', () => {
      const session = createTMLSession();

      const tmlState = getTMLStateFromSession(session);

      expect(tmlState).toBeDefined();
      expect(tmlState?.type).toBe('tml');
    });

    it('should return undefined for non-TML session', () => {
      const session: ISession = {
        id: 'test',
        mode: { type: 'BOOT' },
        metabolism: { energy: 100, heat: 0, load: 0 },
        ui: {
          root: { type: 'box', props: {} },
          lastUpdated: Date.now(),
        },
        history: [],
        context: {},
        turnCount: 0,
      };

      const tmlState = getTMLStateFromSession(session);

      expect(tmlState).toBeUndefined();
    });
  });
});

// ==========================================
// TML Agent Integration Tests
// ==========================================

describe('TML Agent', () => {
  let agent: TMLAgent;

  beforeEach(() => {
    agent = createTMLAgent({
      model: 'gpt-4o-mini',
      apiKey: 'test-key',
    });
  });

  describe('createSession', () => {
    it('should create TML-enabled session', () => {
      const session = agent.createSession();

      expect(session.id).toBeTruthy();
      expect(isTMLSession(session)).toBe(true);
    });

    it('should initialize with valid TML state', () => {
      const session = agent.createSession();

      const tmlState = getTMLStateFromSession(session);
      expect(tmlState).toBeDefined();
      expect(tmlState?.content).toContain('Box');
      expect(tmlState?.snapshot).toBeDefined();
      expect(tmlState?.ansi).toBeDefined();
      expect(tmlState?.metadata).toBeDefined();
    });
  });

  describe('getConfig / updateConfig', () => {
    it('should return current config', () => {
      const config = agent.getConfig();

      expect(config.model).toBe('gpt-4o-mini');
      expect(config.temperature).toBe(0.7);
    });

    it('should update config', () => {
      agent.updateConfig({ temperature: 0.5 });

      const config = agent.getConfig();
      expect(config.temperature).toBe(0.5);
    });
  });

  // Note: process() and processStream() tests would require mocking the OpenAI client
  // These are integration tests that should be run with actual API access or proper mocking
  describe('process (integration)', () => {
    it('should handle missing message', async () => {
      const session = agent.createSession();

      const result = await agent.process({
        message: '',
        session,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Message is required');
    });

    it('should handle missing session', async () => {
      const result = await agent.process({
        message: 'Hello',
        session: undefined as unknown as ISession,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Valid session is required');
    });
  });
});

// ==========================================
// End-to-End Flow Tests
// ==========================================

describe('TML Perception Loop Flow', () => {
  it('should complete full flow: input -> snapshot injection -> TML rendering', () => {
    // 1. Create initial session
    const session = createTMLSession();
    const initialSnapshot = getTMLStateFromSession(session)?.snapshot;
    expect(initialSnapshot).toBeDefined();

    // 2. Simulate user input
    const userInput = 'Show system status';

    // 3. Build messages with snapshot injection
    const messages: LLMMessage[] = [
      { role: 'system', content: 'You are AIOS' },
      { role: 'user', content: userInput },
    ];
    const messagesWithSnapshot = injectSnapshot(messages, initialSnapshot);

    // 4. Verify snapshot was injected at the end
    expect(messagesWithSnapshot).toHaveLength(3);
    expect(messagesWithSnapshot[2].content).toContain('[SNAPSHOT]');
    expect(messagesWithSnapshot[2].content).toContain(initialSnapshot!);

    // 5. Simulate LLM response with TML
    const llmResponse = `<Box border="single" title="Status">
  <Stack dir="row">
    <Text color="green">CPU: 45%</Text>
    <Text color="blue">MEM: 60%</Text>
  </Stack>
</Box>`;

    // 6. Extract TML from response
    const extractedTML = extractTMLFromResponse(llmResponse);
    expect(extractedTML).toContain('<Box');
    expect(extractedTML).toContain('Status');

    // 7. Calculate visual heat using protocol functions
    // Token estimate: ~4 chars per token
    const tokenCount = Math.ceil(extractedTML.length / 4);
    // Calculate pixel density from content
    const textContent = extractedTML.replace(/<[^>]+>/g, '');
    const nonSpaceChars = textContent.replace(/\s/g, '').length;
    const pixelDensity = calculatePixelDensity(nonSpaceChars);
    const visualHeat = calculateVisualHeat(tokenCount, pixelDensity);
    expect(pixelDensity).toBeGreaterThanOrEqual(0);
    expect(pixelDensity).toBeLessThanOrEqual(1);

    // 8. Verify TML state structure
    const tmlState: ITMLState = {
      type: 'tml',
      content: extractedTML,
      snapshot: initialSnapshot!,
      ansi: '\x1b[0mTest ANSI',
      metadata: {
        pixelDensity,
        visualHeat,
        lastUpdated: Date.now(),
      },
    };

    expect(isTMLState(tmlState)).toBe(true);
    expect(tmlState.type).toBe('tml');
  });

  it('should handle multiple turns with snapshot updates', () => {
    let session = createTMLSession();

    // Turn 1
    const turn1TML = '<Box border="single">Turn 1</Box>';
    const turn1State: ITMLState = {
      type: 'tml',
      content: turn1TML,
      snapshot: 'Turn 1 Snapshot',
      ansi: 'ANSI 1',
      metadata: { pixelDensity: 0.1, visualHeat: 5, lastUpdated: Date.now() },
    };
    session = { ...session, tml: turn1State, lastSnapshot: turn1State.snapshot } as ISession;

    // Turn 2 - should use Turn 1's snapshot
    const messages: LLMMessage[] = [
      { role: 'system', content: 'System' },
      { role: 'user', content: 'Next' },
    ];
    const messagesWithSnapshot = injectSnapshot(messages, turn1State.snapshot);

    expect(messagesWithSnapshot[2].content).toContain('Turn 1 Snapshot');

    // Turn 2 response
    const turn2TML = '<Box border="double">Turn 2</Box>';
    const turn2State: ITMLState = {
      type: 'tml',
      content: turn2TML,
      snapshot: 'Turn 2 Snapshot',
      ansi: 'ANSI 2',
      metadata: { pixelDensity: 0.2, visualHeat: 10, lastUpdated: Date.now() },
    };
    session = { ...session, tml: turn2State, lastSnapshot: turn2State.snapshot } as ISession;

    // Verify session has updated snapshot
    expect(getTMLStateFromSession(session)?.snapshot).toBe('Turn 2 Snapshot');
  });
});
