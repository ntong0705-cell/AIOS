/**
 * AIOS Kernel Session Tests
 * Tests for session management functionality.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  createSession,
  generateSessionId,
  createDefaultUIState,
  isValidSessionId,
} from '../session/factory';
import {
  updateSessionUI,
  addMessageToHistory,
  incrementTurn,
  updateSessionContext,
  createUserMessage,
  createAssistantMessage,
  createToolMessage,
} from '../session/mutations';
import { formatHistoryForPrompt } from '../session/formatters';
import { SessionManager } from '../session/manager';
import { InMemorySessionStore } from '../stores/memory';
import type { IBox, IText } from '../../protocol/core';

describe('Session Factory Functions', () => {
  describe('generateSessionId', () => {
    it('should generate unique session IDs', () => {
      const id1 = generateSessionId();
      const id2 = generateSessionId();
      expect(id1).toBeTruthy();
      expect(id2).toBeTruthy();
      expect(id1).not.toBe(id2);
    });

    it('should generate IDs with correct format', () => {
      const id = generateSessionId();
      expect(id).toMatch(/^sess_[a-f0-9]{16}$/);
    });
  });

  describe('createDefaultUIState', () => {
    it('should create a valid UI state', () => {
      const state = createDefaultUIState();
      expect(state.root).toBeDefined();
      expect(state.root.type).toBe('box');
      expect(state.lastUpdated).toBeGreaterThan(0);
    });

    it('should have welcome message in root', () => {
      const state = createDefaultUIState();
      const root = state.root as IBox;
      expect(root.children).toBeDefined();
      expect(root.children!.length).toBeGreaterThan(0);
    });
  });

  describe('createSession', () => {
    it('should create a session with default values', () => {
      const session = createSession();
      expect(session.id).toBeTruthy();
      expect(session.ui).toBeDefined();
      expect(session.history).toEqual([]);
      expect(session.context).toEqual({});
      expect(session.turnCount).toBe(0);
    });

    it('should use provided ID', () => {
      const session = createSession({ id: 'custom_id' });
      expect(session.id).toBe('custom_id');
    });

    it('should use provided context', () => {
      const session = createSession({ context: { key: 'value' } });
      expect(session.context.key).toBe('value');
    });
  });
});

describe('Session ID Validation', () => {
  describe('isValidSessionId', () => {
    it('should validate correct session IDs', () => {
      expect(isValidSessionId('sess_abc123def4567890')).toBe(true);
      expect(isValidSessionId('sess_0000000000000000')).toBe(true);
      expect(isValidSessionId('sess_ffffffffffffffff')).toBe(true);
    });

    it('should reject invalid session IDs', () => {
      // Wrong prefix
      expect(isValidSessionId('session_abc123def4567890')).toBe(false);
      // Too short
      expect(isValidSessionId('sess_abc123')).toBe(false);
      // Too long
      expect(isValidSessionId('sess_abc123def45678901')).toBe(false);
      // Invalid characters
      expect(isValidSessionId('sess_abc123def456789g')).toBe(false);
      expect(isValidSessionId('sess_ABC123DEF4567890')).toBe(false);
      // SQL injection attempt
      expect(isValidSessionId("sess_' OR '1'='1")).toBe(false);
      // Path traversal attempt
      expect(isValidSessionId('sess_../../../etc/passwd')).toBe(false);
      // Empty string
      expect(isValidSessionId('')).toBe(false);
      // Special characters
      expect(isValidSessionId('sess_abc123def456789;')).toBe(false);
    });
  });
});

describe('Session Update Functions', () => {
  describe('updateSessionUI', () => {
    it('should update the UI state', () => {
      const session = createSession();
      const newRoot: IText = {
        type: 'text',
        props: { content: 'Updated' },
      };

      const updated = updateSessionUI(session, newRoot);
      expect(updated.ui.root).toBe(newRoot);
      expect(updated.ui.lastUpdated).toBeGreaterThan(session.ui.lastUpdated);
    });

    it('should not mutate original session', () => {
      const session = createSession();
      const originalRoot = session.ui.root;
      const newRoot: IText = {
        type: 'text',
        props: { content: 'Updated' },
      };

      updateSessionUI(session, newRoot);
      expect(session.ui.root).toBe(originalRoot);
    });
  });

  describe('addMessageToHistory', () => {
    it('should add a message to history', () => {
      const session = createSession();
      const message = createUserMessage('Hello');

      const updated = addMessageToHistory(session, message);
      expect(updated.history).toHaveLength(1);
      expect(updated.history[0].content).toBe('Hello');
    });

    it('should preserve existing history', () => {
      const session = createSession();
      const msg1 = createUserMessage('First');
      const msg2 = createAssistantMessage('Second');

      let updated = addMessageToHistory(session, msg1);
      updated = addMessageToHistory(updated, msg2);

      expect(updated.history).toHaveLength(2);
    });
  });

  describe('incrementTurn', () => {
    it('should increment turn count', () => {
      const session = createSession();
      expect(session.turnCount).toBe(0);

      const updated = incrementTurn(session);
      expect(updated.turnCount).toBe(1);
    });
  });

  describe('updateSessionContext', () => {
    it('should update context values', () => {
      const session = createSession();
      const updated = updateSessionContext(session, { newKey: 'newValue' });

      expect(updated.context.newKey).toBe('newValue');
    });

    it('should merge with existing context', () => {
      const session = createSession({ context: { existing: 'value' } });
      const updated = updateSessionContext(session, { newKey: 'newValue' });

      expect(updated.context.existing).toBe('value');
      expect(updated.context.newKey).toBe('newValue');
    });

    describe('Prototype Pollution Protection', () => {
      it('should prevent __proto__ pollution', () => {
        const session = createSession();
        const updated = updateSessionContext(session, {
          __proto__: { polluted: true },
          safeKey: 'safeValue',
        });

        expect(updated.context.safeKey).toBe('safeValue');
        // Verify __proto__ was not added as an own property
        expect(Object.prototype.hasOwnProperty.call(updated.context, '__proto__')).toBe(false);
        expect(({} as any).polluted).toBeUndefined();
      });

      it('should prevent constructor pollution', () => {
        const session = createSession();
        const updated = updateSessionContext(session, {
          constructor: { polluted: true },
          safeKey: 'safeValue',
        });

        expect(updated.context.safeKey).toBe('safeValue');
        // Verify constructor was not added as an own property
        expect(Object.prototype.hasOwnProperty.call(updated.context, 'constructor')).toBe(false);
      });

      it('should prevent prototype pollution', () => {
        const session = createSession();
        const updated = updateSessionContext(session, {
          prototype: { polluted: true },
          safeKey: 'safeValue',
        });

        expect(updated.context.safeKey).toBe('safeValue');
        expect(updated.context.prototype).toBeUndefined();
      });

      it('should allow nested objects with safe keys', () => {
        const session = createSession();
        const updated = updateSessionContext(session, {
          nested: { key: 'value' },
          array: [1, 2, 3],
        });

        expect(updated.context.nested).toEqual({ key: 'value' });
        expect(updated.context.array).toEqual([1, 2, 3]);
      });
    });
  });
});

describe('Message Factory Functions', () => {
  describe('createUserMessage', () => {
    it('should create a user message', () => {
      const msg = createUserMessage('Hello');
      expect(msg.role).toBe('user');
      expect(msg.content).toBe('Hello');
      expect(msg.timestamp).toBeGreaterThan(0);
    });
  });

  describe('createAssistantMessage', () => {
    it('should create an assistant message', () => {
      const msg = createAssistantMessage('Hi there');
      expect(msg.role).toBe('assistant');
      expect(msg.content).toBe('Hi there');
    });
  });

  describe('createToolMessage', () => {
    it('should create a tool message', () => {
      const msg = createToolMessage('UPDATE_UI', { success: true });
      expect(msg.role).toBe('tool');
      expect(msg.toolName).toBe('UPDATE_UI');
      expect(msg.result).toEqual({ success: true });
    });
  });
});

describe('formatHistoryForPrompt', () => {
  it('should format empty history', () => {
    const session = createSession();
    const formatted = formatHistoryForPrompt(session);
    expect(formatted).toBe('No previous conversation.');
  });

  it('should format messages', () => {
    const session = createSession();
    session.history.push(createUserMessage('Hello'));
    session.history.push(createAssistantMessage('Hi!'));

    const formatted = formatHistoryForPrompt(session);
    expect(formatted).toContain('User:');
    expect(formatted).toContain('Hello');
    expect(formatted).toContain('Assistant:');
    expect(formatted).toContain('Hi!');
  });
});

describe('InMemorySessionStore', () => {
  let store: InMemorySessionStore;

  beforeEach(() => {
    store = new InMemorySessionStore();
  });

  it('should store and retrieve sessions', async () => {
    const session = createSession();
    await store.save(session);

    const retrieved = await store.get(session.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.id).toBe(session.id);
  });

  it('should return undefined for non-existent session', async () => {
    const retrieved = await store.get('non_existent');
    expect(retrieved).toBeUndefined();
  });

  it('should reject invalid session IDs on get', async () => {
    const retrieved = await store.get("sess_' OR '1'='1");
    expect(retrieved).toBeUndefined();
  });

  it('should reject invalid session IDs on save', async () => {
    const session = createSession({ id: 'invalid-id' });
    await expect(store.save(session)).rejects.toThrow('Invalid session ID format');
  });

  it('should reject invalid session IDs on delete', async () => {
    // Should not throw, just silently return
    await expect(store.delete('invalid-id')).resolves.toBeUndefined();
  });

  it('should delete sessions', async () => {
    const session = createSession();
    await store.save(session);
    await store.delete(session.id);

    const retrieved = await store.get(session.id);
    expect(retrieved).toBeUndefined();
  });

  it('should list all sessions', async () => {
    const session1 = createSession();
    const session2 = createSession();
    await store.save(session1);
    await store.save(session2);

    const sessions = await store.list();
    expect(sessions).toHaveLength(2);
  });

  it('should clear all sessions', async () => {
    const session = createSession();
    await store.save(session);
    await store.clear();

    const sessions = await store.list();
    expect(sessions).toHaveLength(0);
  });
});

describe('SessionManager', () => {
  let manager: SessionManager;

  beforeEach(() => {
    manager = new SessionManager();
  });

  it('should create sessions', async () => {
    const session = await manager.createSession();
    expect(session.id).toBeTruthy();
    expect(await manager.getSession(session.id)).toBeDefined();
  });

  it('should update sessions', async () => {
    const session = await manager.createSession();
    const newRoot: IText = {
      type: 'text',
      props: { content: 'Updated' },
    };

    await manager.updateSessionUI(session.id, newRoot);
    const updated = await manager.getSession(session.id);
    expect(updated!.ui.root).toEqual(newRoot);
  });

  it('should add messages', async () => {
    const session = await manager.createSession();
    await manager.addMessage(session.id, createUserMessage('Hello'));

    const updated = await manager.getSession(session.id);
    expect(updated!.history).toHaveLength(1);
  });

  it('should delete sessions', async () => {
    const session = await manager.createSession();
    await manager.deleteSession(session.id);

    expect(await manager.getSession(session.id)).toBeUndefined();
  });

  it('should list all session IDs', async () => {
    await manager.createSession();
    await manager.createSession();

    const sessionIds = await manager.listSessionIds();
    expect(sessionIds).toHaveLength(2);
  });
});
