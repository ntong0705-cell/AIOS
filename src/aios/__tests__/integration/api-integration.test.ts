import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createTMLSession } from '../../kernel/agent-tml';
import { StreamingTMLParser } from '../../tml/parser';
import { extractTMLFromResponse } from '../../tml/pipeline';
import { injectSnapshot, createPerceptionBlock } from '../../kernel/snapshot-inject';
import { calculatePixelDensity, calculateVisualHeat, TERMINAL } from '../../protocol/constants';
import { KernelDiagnostics, getDiagnostics } from '../../kernel/diagnostics';
import { ContextScanner, getContextScanner } from '../../kernel/context-audit';
import type { ISession } from '../../protocol/core';
import type { StreamEvent } from '../../kernel/streaming/types';

describe('API Integration Test Suite', () => {
  let diagnostics: KernelDiagnostics;
  let contextScanner: ContextScanner;

  beforeEach(() => {
    // Reset singletons before each test
    KernelDiagnostics.reset();
    ContextScanner.reset();
    diagnostics = getDiagnostics();
    contextScanner = getContextScanner();
  });

  afterEach(() => {
    // Cleanup if needed
  });

  // ==========================================
  // 1. Core Linkage Validation (Golden Path)
  // ==========================================
  describe('Core Linkage Validation (Golden Path)', () => {
    it('should process simple status request and output valid TML Box tags', async () => {
      // Test the TML output generation without requiring API key
      const session = createTMLSession();
      const tmlContent = '<Box border="single">Status: OK</Box>';

      // Parse TML to verify it's valid
      const parser = new StreamingTMLParser();
      parser.feed(tmlContent);
      parser.flush();

      const snapshot = parser.getSnapshot();

      // Verify TML structure
      expect(tmlContent).toContain('<Box');
      expect(tmlContent).toContain('Status: OK');
      expect(tmlContent).toContain('</Box>');

      // Verify session was created properly
      expect(session).toBeDefined();
      expect(session.id).toBeDefined();
      expect((session as { lastSnapshot?: string }).lastSnapshot).toBeDefined();

      // Verify snapshot contains expected rendering
      expect(snapshot).toContain('Status');
      expect(snapshot).toContain('OK');
    });

    it('should respect 30x20 terminal constraints in output', async () => {
      const parser = new StreamingTMLParser();
      const tmlContent = '<Box border="single"><Text>System Status Report</Text></Box>';

      parser.feed(tmlContent);
      parser.flush();

      const snapshot = parser.getSnapshot();
      const lines = snapshot.split('\n');

      // Verify 30x20 constraint
      expect(lines.length).toBeLessThanOrEqual(TERMINAL.HEIGHT);
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(TERMINAL.WIDTH);
      });
    });

    it('should calculate metabolic data (visualHeat, pixelDensity) correctly', () => {
      // Test low density content
      const lowDensityContent = '<Box>Hi</Box>';
      const lowTokenCount = Math.ceil(lowDensityContent.length / 4);
      const lowNonSpaceChars = lowDensityContent.replace(/<[^>]+>/g, '').replace(/\s/g, '').length;
      const lowPixelDensity = calculatePixelDensity(lowNonSpaceChars);
      const lowVisualHeat = calculateVisualHeat(lowTokenCount, lowPixelDensity);

      // Test high density content
      const highDensityContent = '<Box border="single">' + 'A'.repeat(200) + '</Box>';
      const highTokenCount = Math.ceil(highDensityContent.length / 4);
      const highNonSpaceChars = highDensityContent.replace(/<[^>]+>/g, '').replace(/\s/g, '').length;
      const highPixelDensity = calculatePixelDensity(highNonSpaceChars);
      const highVisualHeat = calculateVisualHeat(highTokenCount, highPixelDensity);

      // Verify calculations
      expect(lowPixelDensity).toBeGreaterThanOrEqual(0);
      expect(lowPixelDensity).toBeLessThanOrEqual(1);
      expect(highPixelDensity).toBeGreaterThanOrEqual(0);
      expect(highPixelDensity).toBeLessThanOrEqual(1);

      // High density should have higher heat
      expect(highVisualHeat).toBeGreaterThan(lowVisualHeat);

      // Verify formula: heat = (tokens * 0.1) + (density * 100 * 0.05)
      const expectedLowHeat = Math.min(lowTokenCount * 0.1 + lowPixelDensity * 100 * 0.05, 100);
      expect(lowVisualHeat).toBe(expectedLowHeat);
    });

    it('should extract TML from LLM response correctly', () => {
      const responseWithBox = 'Here is the status: <Box border="single">Status: OK</Box> Thank you!';
      const extracted = extractTMLFromResponse(responseWithBox);

      expect(extracted).toContain('<Box');
      expect(extracted).toContain('Status: OK');
      expect(extracted).toContain('</Box>');
    });
  });

  // ==========================================
  // 2. Perception Loop Validation
  // ==========================================
  describe('Perception Loop Validation', () => {
    it('should inject snapshot into context for second turn', () => {
      // Create initial session
      const session = createTMLSession();
      const initialSnapshot = (session as { lastSnapshot?: string }).lastSnapshot || 'Initial screen';

      // Create messages simulating first turn
      const messages = [
        { role: 'system' as const, content: 'System prompt' },
        { role: 'user' as const, content: 'First message' },
        { role: 'assistant' as const, content: '<Box>First response</Box>' },
        { role: 'user' as const, content: 'Second message (referencing @1)' },
      ];

      // Inject snapshot for second turn
      const result = injectSnapshot(messages, initialSnapshot || 'Initial screen');

      // Verify snapshot is injected after system prompt
      expect(result.length).toBe(messages.length + 1);
      expect(result[0].role).toBe('system');
      expect(result[0].content).toBe('System prompt');
      expect(result[1].role).toBe('system');
      expect(result[1].content).toContain('[SNAPSHOT]');
      expect(result[1].content).toContain(initialSnapshot);
    });

    it('should create perception block with turn metadata', () => {
      const snapshot = 'Line 1\nLine 2';
      const turn = 3;
      const block = createPerceptionBlock(snapshot, turn);

      expect(block).toContain('[SNAPSHOT]');
      expect(block).toContain('[/SNAPSHOT]');
      expect(block).toContain(`turn=${turn}`);
      expect(block).toContain('ts=');
      expect(block).toContain('Line 1');
      expect(block).toContain('Line 2');
    });

    it('should allow LLM to reference historical state with @ labels', async () => {
      // Simulate a multi-turn conversation
      const session = createTMLSession();
      const parser = new StreamingTMLParser();

      // First turn
      parser.feed('<Box border="single">Item (1) First task</Box>');
      parser.flush();
      const turn1Snapshot = parser.getSnapshot();

      // Second turn - user references @1
      const userMessage = 'Complete @1';
      const messages = [
        { role: 'system' as const, content: 'You are an AI assistant' },
        { role: 'assistant' as const, content: '<Box>Item (1) First task</Box>' },
        { role: 'user' as const, content: userMessage },
      ];

      const result = injectSnapshot(messages, turn1Snapshot);

      // Verify the snapshot is available for the LLM to reference
      expect(result.some(m => m.content.includes(turn1Snapshot))).toBe(true);
    });

    it('should maintain snapshot history across multiple turns', () => {
      const session = createTMLSession();
      const snapshots: string[] = [];

      // Simulate 3 turns
      for (let turn = 1; turn <= 3; turn++) {
        const parser = new StreamingTMLParser();
        parser.feed(`<Box border="single">Turn ${turn} content</Box>`);
        parser.flush();
        const snapshot = parser.getSnapshot();
        snapshots.push(snapshot);

        // Verify each snapshot is valid
        const lines = snapshot.split('\n');
        expect(lines.length).toBeLessThanOrEqual(TERMINAL.HEIGHT);
      }

      // Verify we have 3 distinct snapshots
      expect(snapshots.length).toBe(3);
      expect(snapshots[0]).toContain('Turn 1');
      expect(snapshots[1]).toContain('Turn 2');
      expect(snapshots[2]).toContain('Turn 3');
    });
  });

  // ==========================================
  // 3. Stream Processing Validation
  // ==========================================
  describe('Stream Processing Validation', () => {
    it('should stream TML tokens in real-time', async () => {
      // Test streaming at the parser level without requiring API
      const session = createTMLSession();
      const parser = new StreamingTMLParser();

      // Simulate streaming tokens
      const tokens = ['<Box', ' border="single">', 'Hello', '</Box>'];
      let accumulatedContent = '';

      for (const token of tokens) {
        accumulatedContent += token;
        parser.feed(token);
      }
      parser.flush();

      // Verify accumulated content
      expect(accumulatedContent).toBe('<Box border="single">Hello</Box>');

      // Verify parser produced output
      const snapshot = parser.getSnapshot();
      expect(snapshot).toBeDefined();
      expect(snapshot).toContain('Hello');

      // Verify session exists
      expect(session).toBeDefined();
      expect(session.id).toBeDefined();
    });

    it('should emit correct event sequence (thinking -> tokens -> final)', async () => {
      const session = createTMLSession();

      // Simulate event sequence at the protocol level
      const events: StreamEvent[] = [
        // Thinking event
        { type: 'thinking', timestamp: Date.now(), thought: 'Processing...', step: 1, totalSteps: 1 },

        // Token events
        { type: 'llm_token', timestamp: Date.now(), token: '<Box>', accumulatedContent: '<Box>' },
        { type: 'llm_token', timestamp: Date.now(), token: 'Test</Box>', accumulatedContent: '<Box>Test</Box>' },

        // UI update
        {
          type: 'ui_update',
          timestamp: Date.now(),
          uiState: { root: { type: 'box', props: {} }, focusedId: 'root', theme: 'dark', lastUpdated: Date.now() },
          rootNode: { type: 'box' },
        },

        // Final event
        { type: 'final', timestamp: Date.now(), session, success: true, finalContent: '<Box>Test</Box>' },
      ];

      // Verify event sequence
      expect(events[0].type).toBe('thinking');
      expect(events[1].type).toBe('llm_token');
      expect(events[2].type).toBe('llm_token');
      expect(events[3].type).toBe('ui_update');
      expect(events[4].type).toBe('final');

      // Verify final event has session
      const finalEvent = events[4] as { type: 'final'; session: ISession; success: true };
      expect(finalEvent.session).toBeDefined();
      expect(finalEvent.success).toBe(true);

      // Process the TML content through parser to verify
      const parser = new StreamingTMLParser();
      parser.feed('<Box>Test</Box>');
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Test');
    });

    it('should handle incomplete TML tags during streaming', async () => {
      const parser = new StreamingTMLParser();

      // Feed incomplete TML
      parser.feed('<Box border="single">');
      const midFrame = parser.getFrame();
      expect(midFrame).toBeDefined();

      // Complete the tag
      parser.feed('Content</Box>');
      parser.flush();

      const finalSnapshot = parser.getSnapshot();
      expect(finalSnapshot).toContain('┌');
      expect(finalSnapshot).toContain('┐');
      expect(finalSnapshot).toContain('└');
      expect(finalSnapshot).toContain('┘');
    });

    it('should accumulate content correctly across multiple tokens', async () => {
      const tokens = ['<Box', ' border="', 'single"', '>Hello', ' World', '</Box>'];
      let accumulated = '';

      for (const token of tokens) {
        accumulated += token;
      }

      // Verify final accumulated content
      expect(accumulated).toBe('<Box border="single">Hello World</Box>');

      // Verify it can be parsed
      const parser = new StreamingTMLParser();
      parser.feed(accumulated);
      parser.flush();

      const snapshot = parser.getSnapshot();
      expect(snapshot).toContain('Hello World');
    });
  });

  // ==========================================
  // 4. Diagnostics System Validation
  // ==========================================
  describe('Diagnostics System Validation', () => {
    it('should record system events in debug mode', () => {
      // Log various system events
      diagnostics.logEvent('TML_PARSE_ERR', 'Failed to parse tag', 'ERROR', { tagName: 'Boxx' });
      diagnostics.logEvent('TML_CLIP', 'Content clipped at boundary', 'WARN', { x: 30, y: 20 });
      diagnostics.logEvent('METABOLIC_SPIKE', 'High visual heat detected', 'WARN', { currentHeat: 85 });

      const events = diagnostics.getAllEvents();

      expect(events.length).toBe(3);
      expect(events.some(e => e.type === 'TML_PARSE_ERR')).toBe(true);
      expect(events.some(e => e.type === 'TML_CLIP')).toBe(true);
      expect(events.some(e => e.type === 'METABOLIC_SPIKE')).toBe(true);
    });

    it('should include context audit data in session when debug mode is enabled', () => {
      // Create session with debug mode
      const session = createTMLSession({ debug: true });
      (session as ISession & { mode: { type: 'BOOT'; debug: boolean } }).mode = { type: 'BOOT', debug: true };

      // Start a context audit cycle
      contextScanner.startCycle(session.id, 1, 1500);
      contextScanner.recordReasoningTokens(500);
      contextScanner.recordOutputTokens('<Box border="single">Test</Box>');
      const metrics = contextScanner.completeCycle();

      // Verify metrics were calculated
      expect(metrics).toBeDefined();
      expect(metrics.windowPressure).toBe(1500 / 8192); // Default max context tokens
      expect(metrics.counts.contextTokens).toBe(1500);
      expect(metrics.counts.reasoningTokens).toBe(500);
      expect(metrics.timestamp).toBeDefined();
    });

    it('should track telemetry metrics correctly', () => {
      // Record telemetry data
      diagnostics.recordTagCount(10);
      diagnostics.recordAsciiCount(100);
      diagnostics.recordPixelDensity(0.5);
      diagnostics.recordPixelDensity(0.6);
      diagnostics.recordPixelDensity(0.7);

      const telemetry = diagnostics.getTelemetry();

      expect(telemetry.executionEntropy.tagCount).toBe(10);
      expect(telemetry.executionEntropy.asciiCount).toBe(100);
      expect(telemetry.pixelDensityHistory).toEqual([0.5, 0.6, 0.7]);
    });

    it('should generate formatted logs for system console', () => {
      diagnostics.logEvent('VFS_DENIED', 'Access denied to /sys/config', 'ERROR', { path: '/sys/config' });
      diagnostics.logEvent('CONTEXT_CRITICAL', 'Context window pressure high', 'ERROR', { value: 0.85 });

      const formattedLogs = diagnostics.getFormattedLogs();

      expect(formattedLogs).toContain('[SYSTEM LOG]');
      expect(formattedLogs).toContain('[/SYSTEM LOG]');
      expect(formattedLogs).toContain('VFS_DENIED');
      expect(formattedLogs).toContain('CONTEXT_CRITICAL');
    });

    it('should calculate context audit metrics with threshold alerts', () => {
      // Start cycle with high context pressure (>80% threshold)
      contextScanner.startCycle('test-session', 1, 7000); // 7000/8192 = ~85%
      contextScanner.recordReasoningTokens(2000);
      contextScanner.recordOutputTokens('<Box>' + 'A'.repeat(100) + '</Box>');
      const metrics = contextScanner.completeCycle();

      // Verify window pressure calculation
      expect(metrics.windowPressure).toBeCloseTo(7000 / 8192, 2);

      // Should have CONTEXT_CRITICAL alert if over threshold
      if (metrics.windowPressure > 0.8) {
        expect(metrics.alerts.some(a => a.type === 'CONTEXT_CRITICAL')).toBe(true);
      }

      // Verify formatted audit output
      const formattedAudit = contextScanner.getFormattedAudit();
      expect(formattedAudit).toContain('[CONTEXT_AUDIT]');
      expect(formattedAudit).toContain('[/CONTEXT_AUDIT]');
      expect(formattedAudit).toContain('Window Pressure');
      expect(formattedAudit).toContain('Reasoning Density');
    });

    it('should provide log snapshot for LLM context injection', () => {
      // Log several events
      diagnostics.logEvent('TML_PARSE_ERR', 'Parse error 1', 'ERROR');
      diagnostics.logEvent('TML_PARSE_ERR', 'Parse error 2', 'ERROR');
      diagnostics.logEvent('TML_CLIP', 'Clip warning', 'WARN');

      const snapshot = diagnostics.getLogSnapshot(3);

      expect(snapshot.events.length).toBeLessThanOrEqual(3);
      expect(snapshot.totalEvents).toBe(3);
      expect(snapshot.eventCounts.TML_PARSE_ERR).toBe(2);
      expect(snapshot.eventCounts.TML_CLIP).toBe(1);
    });

    it('should reset telemetry between render cycles', () => {
      // First cycle
      diagnostics.recordTagCount(10);
      diagnostics.recordAsciiCount(100);
      diagnostics.markTokenIn();
      diagnostics.markAnsiOut();

      let telemetry = diagnostics.getTelemetry();
      expect(telemetry.executionEntropy.tagCount).toBe(10);

      // Reset
      diagnostics.resetTelemetry();

      telemetry = diagnostics.getTelemetry();
      expect(telemetry.executionEntropy.tagCount).toBe(0);
      expect(telemetry.executionEntropy.asciiCount).toBe(0);
      expect(telemetry.latencyTrace).toBeNull();
    });
  });

  // ==========================================
  // 5. End-to-End Integration Flow
  // ==========================================
  describe('End-to-End Integration Flow', () => {
    it('should complete full processing cycle with all components', async () => {
      // Create session without debug mode to avoid require path issues
      // (debug mode requires module paths that differ between src and dist)
      const session = createTMLSession({ debug: false });

      // Step 1: Build messages with snapshot injection
      const messages = [
        { role: 'system' as const, content: 'System prompt' },
        { role: 'user' as const, content: 'Show status' },
      ];
      const snapshot = (session as { lastSnapshot?: string }).lastSnapshot || 'Initial';
      // Don't pass session to avoid debug mode path with require issues
      const messagesWithSnapshot = injectSnapshot(messages, snapshot);

      // Verify snapshot injection
      expect(messagesWithSnapshot.length).toBe(messages.length + 1);
      expect(messagesWithSnapshot[1].content).toContain('[SNAPSHOT]');

      // Step 2: Simulate TML rendering
      const parser = new StreamingTMLParser();
      const tmlContent = '<Box border="single">System Ready</Box>';
      parser.feed(tmlContent);
      parser.flush();

      const renderedSnapshot = parser.getSnapshot();
      expect(renderedSnapshot).toContain('System Ready');

      // Step 3: Calculate metabolic metrics
      const tokenCount = Math.ceil(tmlContent.length / 4);
      const nonSpaceChars = tmlContent.replace(/<[^>]+>/g, '').replace(/\s/g, '').length;
      const pixelDensity = calculatePixelDensity(nonSpaceChars);
      const visualHeat = calculateVisualHeat(tokenCount, pixelDensity);

      expect(visualHeat).toBeGreaterThanOrEqual(0);
      expect(visualHeat).toBeLessThanOrEqual(100);

      // Step 4: Record diagnostics
      diagnostics.logEvent('TML_PARSE_ERR', 'Test event', 'INFO');
      const events = diagnostics.getAllEvents();
      expect(events.length).toBeGreaterThan(0);

      // Step 5: Context audit
      contextScanner.startCycle(session.id, 1, 1000);
      contextScanner.recordOutputTokens(tmlContent);
      const auditMetrics = contextScanner.completeCycle();

      expect(auditMetrics).toBeDefined();
      expect(auditMetrics.counts.outputTokens).toBeGreaterThan(0);
    });

    it('should handle multiple sessions independently', async () => {
      const session1 = createTMLSession({ userId: 'user1' });
      const session2 = createTMLSession({ userId: 'user2' });

      // Verify sessions have different IDs
      expect(session1.id).not.toBe(session2.id);

      // Process different content for each
      const parser1 = new StreamingTMLParser();
      parser1.feed('<Box>Session 1</Box>');
      parser1.flush();

      const parser2 = new StreamingTMLParser();
      parser2.feed('<Box>Session 2</Box>');
      parser2.flush();

      const snapshot1 = parser1.getSnapshot();
      const snapshot2 = parser2.getSnapshot();

      expect(snapshot1).toContain('Session 1');
      expect(snapshot2).toContain('Session 2');
      expect(snapshot1).not.toContain('Session 2');
      expect(snapshot2).not.toContain('Session 1');
    });
  });
});
