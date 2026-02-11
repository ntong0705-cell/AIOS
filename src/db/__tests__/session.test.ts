/**
 * AIOS Database Session Persistence Tests
 * Tests for DrizzleSessionStore and database operations.
 */

import { DrizzleSessionStore } from '@/services/stores/drizzle';
import { createSession } from '@/services/session/factory';
import { createUserMessage, createAssistantMessage, createToolMessage } from '@/services/session/mutations';
import { initializeDatabase, closeDatabase, runMigrations } from '../index';
import type { ISession, SystemMode } from '@/schemas/core';

// Use in-memory database for tests
const TEST_DB_PATH = ':memory:';

describe('DrizzleSessionStore', () => {
  let store: DrizzleSessionStore;

  beforeAll(() => {
    initializeDatabase({ url: TEST_DB_PATH, verbose: false });
    runMigrations();
  });

  afterAll(() => {
    closeDatabase();
  });

  beforeEach(() => {
    store = new DrizzleSessionStore(false); // Don't auto-init, already done
  });

  afterEach(async () => {
    await store.clear();
  });

  describe('Basic CRUD Operations', () => {
    it('should save and retrieve a session', async () => {
      const session = createSession();
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(session.id);
    });

    it('should return undefined for non-existent session', async () => {
      const retrieved = await store.get('non-existent-id');
      expect(retrieved).toBeUndefined();
    });

    it('should delete a session', async () => {
      const session = createSession();
      await store.save(session);
      await store.delete(session.id);

      const retrieved = await store.get(session.id);
      expect(retrieved).toBeUndefined();
    });

    it('should list all session IDs', async () => {
      const session1 = createSession();
      const session2 = createSession();

      await store.save(session1);
      await store.save(session2);

      const ids = await store.list();
      expect(ids).toHaveLength(2);
      expect(ids).toContain(session1.id);
      expect(ids).toContain(session2.id);
    });

    it('should clear all sessions', async () => {
      const session1 = createSession();
      const session2 = createSession();

      await store.save(session1);
      await store.save(session2);
      await store.clear();

      const ids = await store.list();
      expect(ids).toHaveLength(0);
    });
  });

  describe('Metabolism Persistence', () => {
    it('should persist energy level', async () => {
      const session = createSession({
        metabolism: { energy: 75, heat: 30, load: 10 },
      });

      await store.save(session);
      const retrieved = await store.get(session.id);

      expect(retrieved!.metabolism.energy).toBe(75);
      expect(retrieved!.metabolism.heat).toBe(30);
      expect(retrieved!.metabolism.load).toBe(10);
    });

    it('should persist zero energy', async () => {
      const session = createSession({
        metabolism: { energy: 0, heat: 100, load: 50 },
      });

      await store.save(session);
      const retrieved = await store.get(session.id);

      expect(retrieved!.metabolism.energy).toBe(0);
      expect(retrieved!.metabolism.heat).toBe(100);
    });

    it('should update metabolism on save', async () => {
      const session = createSession({
        metabolism: { energy: 100, heat: 0, load: 0 },
      });

      await store.save(session);

      // Update metabolism
      const updatedSession = {
        ...session,
        metabolism: { energy: 50, heat: 25, load: 10 },
      };

      await store.save(updatedSession);
      const retrieved = await store.get(session.id);

      expect(retrieved!.metabolism.energy).toBe(50);
      expect(retrieved!.metabolism.heat).toBe(25);
    });
  });

  describe('SystemMode Persistence', () => {
    it('should persist BOOT mode', async () => {
      const session = createSession({ mode: { type: 'BOOT' } });
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.mode).toEqual({ type: 'BOOT' });
    });

    it('should persist ROOT mode', async () => {
      const mode: SystemMode = { type: 'ROOT', view: 'dashboard' };
      const session = createSession({ mode });
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.mode).toEqual(mode);
    });

    it('should persist ROOT launcher mode', async () => {
      const mode: SystemMode = { type: 'ROOT', view: 'launcher' };
      const session = createSession({ mode });
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.mode).toEqual(mode);
    });

    it('should persist APP mode', async () => {
      const mode: SystemMode = {
        type: 'APP',
        appId: 'test-app',
        appState: { foo: 'bar', count: 42 },
      };
      const session = createSession({ mode });
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.mode).toEqual(mode);
    });

    it('should persist INTERRUPT mode', async () => {
      const mode: SystemMode = {
        type: 'INTERRUPT',
        priority: 2,
        message: 'Test interrupt',
        origin: 'test',
      };
      const session = createSession({ mode });
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.mode).toEqual(mode);
    });

    it('should persist mode transitions', async () => {
      const session = createSession({ mode: { type: 'BOOT' } });
      await store.save(session);

      // Transition to ROOT
      const rootMode: SystemMode = { type: 'ROOT', view: 'dashboard' };
      await store.save({ ...session, mode: rootMode });

      let retrieved = await store.get(session.id);
      expect(retrieved!.mode.type).toBe('ROOT');

      // Transition to APP
      const appMode: SystemMode = {
        type: 'APP',
        appId: 'my-app',
        appState: {},
      };
      await store.save({ ...session, mode: appMode });

      retrieved = await store.get(session.id);
      expect(retrieved!.mode.type).toBe('APP');
      expect((retrieved!.mode as any).appId).toBe('my-app');
    });
  });

  describe('UI State Persistence', () => {
    it('should persist UI root node', async () => {
      const session = createSession();
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.ui.root).toBeDefined();
      expect(retrieved!.ui.root.type).toBe('box');
    });

    it('should persist focused element ID', async () => {
      const session = createSession();
      session.ui.focusedId = 'test-element';
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.ui.focusedId).toBe('test-element');
    });

    it('should persist theme', async () => {
      const session = createSession();
      session.ui.theme = 'light';
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.ui.theme).toBe('light');
    });
  });

  describe('Message History Persistence', () => {
    it('should persist empty history', async () => {
      const session = createSession();
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.history).toEqual([]);
    });

    it('should persist user messages', async () => {
      const session = createSession();
      session.history.push(createUserMessage('Hello'));
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.history).toHaveLength(1);
      expect(retrieved!.history[0].role).toBe('user');
      expect((retrieved!.history[0] as any).content).toBe('Hello');
    });

    it('should persist assistant messages', async () => {
      const session = createSession();
      session.history.push(createAssistantMessage('Hi there!'));
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.history).toHaveLength(1);
      expect(retrieved!.history[0].role).toBe('assistant');
    });

    it('should persist mixed message history', async () => {
      const session = createSession();
      session.history.push(createUserMessage('Hello'));
      session.history.push(createAssistantMessage('Hi!'));
      session.history.push(createUserMessage('How are you?'));
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.history).toHaveLength(3);
      expect(retrieved!.history[0].role).toBe('user');
      expect(retrieved!.history[1].role).toBe('assistant');
      expect(retrieved!.history[2].role).toBe('user');
    });

    it('should persist messages with tool calls', async () => {
      const session = createSession();
      session.history.push(
        createAssistantMessage('Let me update the UI', [
          { name: 'UPDATE_UI', parameters: { root: { type: 'text', props: { content: 'Test' } } } },
        ])
      );
      await store.save(session);

      const retrieved = await store.get(session.id);
      const assistantMsg = retrieved!.history[0] as any;
      expect(assistantMsg.toolCalls).toBeDefined();
      expect(assistantMsg.toolCalls).toHaveLength(1);
      expect(assistantMsg.toolCalls[0].name).toBe('UPDATE_UI');
    });

    it('should persist content parts in user messages', async () => {
      const session = createSession();
      session.history.push(
        createUserMessage([
          { type: 'text', text: 'Hello' },
          { type: 'image_url', image_url: { url: 'https://example.com/a.png' } },
        ])
      );
      await store.save(session);

      const retrieved = await store.get(session.id);
      const userMsg = retrieved!.history[0] as any;
      expect(userMsg.role).toBe('user');
      expect(Array.isArray(userMsg.content)).toBe(true);
      expect(userMsg.content[0].type).toBe('text');
      expect(userMsg.content[0].text).toBe('Hello');
    });

    it('should persist tool call ids for tool messages', async () => {
      const session = createSession();
      session.history.push(createToolMessage('UPDATE_UI', { success: true }, 'call_abc123'));
      await store.save(session);

      const retrieved = await store.get(session.id);
      const toolMsg = retrieved!.history[0] as any;
      expect(toolMsg.role).toBe('tool');
      expect(toolMsg.toolCallId).toBe('call_abc123');
    });

    it('should persist developer messages', async () => {
      const session = createSession();
      session.history.push({
        role: 'developer',
        content: 'Use concise output.',
        timestamp: Date.now(),
      } as any);
      await store.save(session);

      const retrieved = await store.get(session.id);
      const devMsg = retrieved!.history[0] as any;
      expect(devMsg.role).toBe('developer');
      expect(devMsg.content).toBe('Use concise output.');
    });
  });

  describe('Context Persistence', () => {
    it('should persist context values', async () => {
      const session = createSession({
        context: { customKey: 'customValue', numberValue: 42 },
      });
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.context.customKey).toBe('customValue');
      expect(retrieved!.context.numberValue).toBe(42);
    });

    it('should persist nested context objects', async () => {
      const session = createSession({
        context: {
          nested: { deep: { value: 'found' } },
          array: [1, 2, 3],
        },
      });
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.context.nested.deep.value).toBe('found');
      expect(retrieved!.context.array).toEqual([1, 2, 3]);
    });
  });

  describe('Turn Count Persistence', () => {
    it('should persist turn count', async () => {
      const session = createSession();
      session.turnCount = 5;
      await store.save(session);

      const retrieved = await store.get(session.id);
      expect(retrieved!.turnCount).toBe(5);
    });

    it('should update turn count', async () => {
      const session = createSession();
      session.turnCount = 3;
      await store.save(session);

      const updated = { ...session, turnCount: 4 };
      await store.save(updated);

      const retrieved = await store.get(session.id);
      expect(retrieved!.turnCount).toBe(4);
    });
  });

  describe('getAllSessions', () => {
    it('should return all sessions with history', async () => {
      const session1 = createSession();
      session1.history.push(createUserMessage('Message 1'));

      const session2 = createSession();
      session2.history.push(createUserMessage('Message 2'));

      await store.save(session1);
      await store.save(session2);

      const allSessions = await store.getAllSessions();
      expect(allSessions).toHaveLength(2);

      const ids = allSessions.map((s) => s.id);
      expect(ids).toContain(session1.id);
      expect(ids).toContain(session2.id);
    });

    it('should include history in all sessions', async () => {
      const session = createSession();
      session.history.push(createUserMessage('Test'));
      await store.save(session);

      const allSessions = await store.getAllSessions();
      expect(allSessions[0].history).toHaveLength(1);
    });
  });

  describe('count', () => {
    it('should return 0 for empty store', async () => {
      const count = await store.count();
      expect(count).toBe(0);
    });

    it('should return correct count', async () => {
      await store.save(createSession());
      await store.save(createSession());
      await store.save(createSession());

      const count = await store.count();
      expect(count).toBe(3);
    });
  });

  describe('Cascade Delete', () => {
    it('should delete messages when session is deleted', async () => {
      const session = createSession();
      session.history.push(createUserMessage('Test'));
      await store.save(session);

      await store.delete(session.id);

      // Session should be gone
      const retrieved = await store.get(session.id);
      expect(retrieved).toBeUndefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle save errors gracefully', async () => {
      const invalidSession = null as any;
      await expect(store.save(invalidSession)).rejects.toThrow();
    });

    it('should handle get with invalid id', async () => {
      const result = await store.get('');
      expect(result).toBeUndefined();
    });
  });
});

describe('Session Store Backward Compatibility', () => {
  it('should work with InMemorySessionStore interface', async () => {
    const { InMemorySessionStore } = await import('@/services/stores/memory');
    const memoryStore = new InMemorySessionStore();

    const session = createSession();
    await memoryStore.save(session);

    const retrieved = await memoryStore.get(session.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.id).toBe(session.id);

    memoryStore.destroy();
  });
});
