import {
  injectSnapshot,
  createPerceptionBlock,
  extractSnapshotFromBlock,
  convertTMLMessagesToLLMMessages,
  attachSnapshotToMessage,
  type LLMMessage,
} from '@/services/kernel/snapshot-inject';
import { createTMLSession } from '@/services/kernel/agent-tml';
import { StreamingTMLParser } from '@/services/tml/parser';
import { AnsiBuffer } from '@/services/tml/ansi-buffer';

describe('Snapshot Perception Loop', () => {
  describe('createPerceptionBlock', () => {
    it('should create perception block with metadata', () => {
      const snapshot = 'Line 1\nLine 2';
      const turn = 5;
      const block = createPerceptionBlock(snapshot, { turn: turn, includeTimestamp: true });

      expect(block).toContain('[SNAPSHOT]');
      expect(block).toContain('[/SNAPSHOT]');
      expect(block).toContain(`turn=${turn}`);
      expect(block).toContain('Line 1');
      expect(block).toContain('ts=');
    });

    it('should include timestamp in perception block', () => {
      const before = Date.now();
      const block = createPerceptionBlock('Test', { turn: 1, includeTimestamp: true });
      const after = Date.now();

      // Extract timestamp from block
      const match = block.match(/ts=(\d+)/);
      expect(match).toBeTruthy();

      const timestamp = parseInt(match![1], 10);
      expect(timestamp).toBeGreaterThanOrEqual(before);
      expect(timestamp).toBeLessThanOrEqual(after);
    });

    it('should format snapshot to 80x40', () => {
      const longSnapshot = 'A'.repeat(100) + '\n' + 'B'.repeat(100);
      const block = createPerceptionBlock(longSnapshot, { turn: 1 });

      // Extract content between tags
      const lines = block.split('\n');
      const contentLines = lines.slice(1, -1);

      // Each line should be at most 80 chars
      contentLines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(80);
      });

      // Should have at most 40 lines
      expect(contentLines.length).toBeLessThanOrEqual(40);
    });

    it('should pad short lines to 80 characters', () => {
      const shortSnapshot = 'Short';
      const block = createPerceptionBlock(shortSnapshot, { turn: 1 });

      const lines = block.split('\n');
      const contentLine = lines[1]; // First content line after [SNAPSHOT] tag

      expect(contentLine.length).toBe(80);
      expect(contentLine).toBe('Short'.padEnd(80));
    });
  });

  describe('injectSnapshot', () => {
    it('should inject snapshot after system prompt', () => {
      const messages: LLMMessage[] = [
        { role: 'system', content: 'System prompt' },
        { role: 'user', content: 'User message' },
      ];

      const snapshot = 'Current screen';
      const result = injectSnapshot(messages, snapshot);

      expect(result[0].role).toBe('system');
      expect(result[0].content).toBe('System prompt');
      expect(result[1].role).toBe('system');
      expect(result[1].content).toContain('[SNAPSHOT]');
      expect(result[1].content).toContain('Current screen');
      expect(result[2].role).toBe('user');
      expect(result[2].content).toBe('User message');
    });

    it('should handle messages without system prompt', () => {
      const messages: LLMMessage[] = [
        { role: 'user', content: 'User message' },
      ];

      const snapshot = 'Current screen';
      const result = injectSnapshot(messages, snapshot);

      // Should insert at beginning
      expect(result[0].role).toBe('system');
      expect(result[0].content).toContain('[SNAPSHOT]');
      expect(result[1].role).toBe('user');
    });

    it('should handle empty messages array', () => {
      const messages: LLMMessage[] = [];
      const snapshot = 'Current screen';
      const result = injectSnapshot(messages, snapshot);

      expect(result.length).toBe(1);
      expect(result[0].role).toBe('system');
      expect(result[0].content).toContain('[SNAPSHOT]');
    });

    it('should handle undefined snapshot gracefully', () => {
      const messages: LLMMessage[] = [{ role: 'user', content: 'Hello' }];
      const result = injectSnapshot(messages, undefined);

      expect(result).toEqual(messages);
    });

    it('should handle null snapshot gracefully', () => {
      const messages: LLMMessage[] = [{ role: 'user', content: 'Hello' }];
      const result = injectSnapshot(messages, null as unknown as undefined);

      expect(result).toEqual(messages);
    });

    it('should preserve all existing messages', () => {
      const messages: LLMMessage[] = [
        { role: 'system', content: 'System' },
        { role: 'user', content: 'User 1' },
        { role: 'assistant', content: 'Assistant 1' },
        { role: 'user', content: 'User 2' },
        { role: 'assistant', content: 'Assistant 2' },
      ];

      const snapshot = 'Screen';
      const result = injectSnapshot(messages, snapshot);

      expect(result.length).toBe(6);
      expect(result[0].content).toBe('System');
      expect(result[2].content).toBe('User 1');
      expect(result[3].content).toBe('Assistant 1');
      expect(result[4].content).toBe('User 2');
      expect(result[5].content).toBe('Assistant 2');
    });
  });

  describe('extractSnapshotFromBlock', () => {
    it('should extract snapshot from perception block', () => {
      const block = `[SNAPSHOT] turn=5 ts=1234567890
Line 1
Line 2
[/SNAPSHOT]`;

      const extracted = extractSnapshotFromBlock(block);

      expect(extracted).toBe('Line 1\nLine 2');
    });

    it('should return undefined for invalid block', () => {
      const block = 'Not a valid block';
      const extracted = extractSnapshotFromBlock(block);

      expect(extracted).toBeUndefined();
    });

    it('should handle empty snapshot', () => {
      const block = `[SNAPSHOT]
[/SNAPSHOT]`;

      const extracted = extractSnapshotFromBlock(block);

      expect(extracted).toBe('');
    });

    it('should handle snapshot with special characters', () => {
      const block = `[SNAPSHOT]
┌─ Test ─┐
│ 你好   │
└────────┘
[/SNAPSHOT]`;

      const extracted = extractSnapshotFromBlock(block);

      expect(extracted).toContain('┌─ Test ─┐');
      expect(extracted).toContain('│ 你好   │');
    });
  });

  describe('convertTMLMessagesToLLMMessages', () => {
    it('should convert TML messages to LLM format', () => {
      const tmlMessages = [
        { role: 'user' as const, content: 'Hello', timestamp: Date.now() },
        { role: 'assistant' as const, content: 'Hi there', timestamp: Date.now() },
      ];

      const result = convertTMLMessagesToLLMMessages(tmlMessages);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({ role: 'user', content: 'Hello' });
      expect(result[1]).toEqual({ role: 'assistant', content: 'Hi there' });
    });

    it('should handle empty array', () => {
      const result = convertTMLMessagesToLLMMessages([]);
      expect(result).toEqual([]);
    });

    it('should preserve content exactly', () => {
      const tmlMessages = [
        { role: 'user' as const, content: 'Special chars: <>\&"\'', timestamp: Date.now() },
      ];

      const result = convertTMLMessagesToLLMMessages(tmlMessages);

      expect(result[0].content).toBe('Special chars: <>\&"\'');
    });
  });

  describe('attachSnapshotToMessage', () => {
    it('should attach snapshot to message', () => {
      const message = { role: 'user' as const, content: 'Hello', timestamp: Date.now() };
      const snapshot = 'Screen content';

      const result = attachSnapshotToMessage(message, snapshot);

      expect(result.snapshot).toBe(snapshot.padEnd(80));
      expect(result.role).toBe('user');
      expect(result.content).toBe('Hello');
    });

    it('should format attached snapshot to 80x40', () => {
      const message = { role: 'user' as const, content: 'Hello', timestamp: Date.now() };
      const longSnapshot = 'A'.repeat(100);

      const result = attachSnapshotToMessage(message, longSnapshot);

      // Should be truncated to 80 chars and padded
      expect(result.snapshot!.length).toBe(80);
    });
  });

  describe('End-to-End Perception Flow', () => {
    it('should complete full perception cycle', () => {
      // 1. Create session with initial UI
      const session = createTMLSession();
      expect((session as { lastSnapshot?: string }).lastSnapshot).toBeDefined();

      // 2. Parse some TML to update the snapshot
      const parser = new StreamingTMLParser();
      parser.feed('<Box border="single">Updated UI</Box>');
      parser.flush();

      const newSnapshot = parser.getSnapshot();

      // 3. Create messages and inject snapshot
      const messages: LLMMessage[] = [
        { role: 'system', content: 'You are AIOS' },
        { role: 'user', content: 'Update the screen' },
      ];

      const injectedMessages = injectSnapshot(messages, newSnapshot);

      // 4. Verify perception block is in correct position
      expect(injectedMessages[1].role).toBe('system');
      expect(injectedMessages[1].content).toContain('[SNAPSHOT]');
      // The snapshot should contain the border characters from the Box
      expect(injectedMessages[1].content).toContain('┌');
    });

    it('should handle multiple turns with snapshots', () => {
      const session = createTMLSession();
      const snapshots: string[] = [];

      // Simulate 3 turns
      for (let turn = 1; turn <= 3; turn++) {
        // Create new TML for each turn
        const parser = new StreamingTMLParser();
        parser.feed(`<Box>Turn ${turn}</Box>`);
        parser.flush();

        const snapshot = parser.getSnapshot();
        snapshots.push(snapshot);

        // Create perception block
        const block = createPerceptionBlock(snapshot, { turn: turn });

        // Verify block contains turn number
        expect(block).toContain(`turn=${turn}`);
      }

      // Should have 3 different snapshots
      expect(snapshots.length).toBe(3);
    });

    it('should maintain snapshot consistency with buffer', () => {
      const buffer = new AnsiBuffer();

      // Write content to buffer
      buffer.writeLine(0, '┌─ Test ─┐', 0);
      buffer.writeLine(1, '│ Content│', 0);
      buffer.writeLine(2, '└────────┘', 0);

      const snapshot = buffer.snapshot();

      // Create perception block
      const block = createPerceptionBlock(snapshot, { turn: 1 });

      // Extract and verify
      const extracted = extractSnapshotFromBlock(block);

      expect(extracted).toContain('┌─ Test ─┐');
      expect(extracted).toContain('│ Content│');
      expect(extracted).toContain('└────────┘');
    });
  });

  describe('Snapshot Formatting', () => {
    it('should truncate long lines to 80 chars', () => {
      const longLine = 'A'.repeat(100);
      const block = createPerceptionBlock(longLine, { turn: 1 });

      const lines = block.split('\n');
      const contentLine = lines[1];

      expect(contentLine.length).toBe(80);
      expect(contentLine).toBe('A'.repeat(80));
    });

    it('should truncate more than 40 lines', () => {
      const manyLines = Array(50).fill('Line').join('\n');
      const block = createPerceptionBlock(manyLines, { turn: 1 });

      const lines = block.split('\n');
      // [SNAPSHOT] tag, 40 lines, [/SNAPSHOT] tag
      const contentLines = lines.slice(1, -1);

      expect(contentLines.length).toBeLessThanOrEqual(40);
    });

    it('should handle multiline snapshot with mixed lengths', () => {
      const mixedSnapshot = `Short
${'Medium length line'}
${'A'.repeat(100)}`;

      const block = createPerceptionBlock(mixedSnapshot, { turn: 1 });
      const lines = block.split('\n');
      const contentLines = lines.slice(1, -1);

      // All lines should be exactly 80 chars (padded or truncated)
      contentLines.forEach(line => {
        expect(line.length).toBe(80);
      });
    });
  });
});
