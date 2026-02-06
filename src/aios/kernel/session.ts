/**
 * AIOS Session Management
 *
 * Handles session state creation, updates, and persistence.
 * Sessions maintain conversation history, UI state, and context between turns.
 */

import { v4 as uuidv4 } from 'uuid';
import type { ISession, IUIState, IVirtualNode } from '../protocol/core';
import type {
  SessionOptions,
  ISessionStore,
  Message,
  UserMessage,
  AssistantMessage,
  ToolMessage,
} from './types';

// ==========================================
// Default UI State
// ==========================================

/**
 * Creates a default welcome screen UI state.
 */
export function createDefaultUIState(): IUIState {
  const now = Date.now();
  return {
    root: {
      type: 'box',
      id: 'welcome-screen',
      props: {
        borderStyle: 'double',
        borderColor: 'green',
        title: ' AIOS Terminal ',
        flexDirection: 'column',
        padding: 1,
      },
      children: [
        {
          type: 'text',
          id: 'welcome-title',
          props: {
            content: 'Welcome to AIOS',
            color: 'green',
            bold: true,
          },
        },
        {
          type: 'text',
          id: 'welcome-subtitle',
          props: {
            content: 'Type a command to begin...',
            color: 'gray',
          },
        },
      ],
    },
    focusedId: 'welcome-screen',
    theme: 'dark',
    lastUpdated: now,
  };
}

// ==========================================
// Session Factory
// ==========================================

/**
 * Creates a new session with unique ID and initial state.
 */
export function createSession(options: SessionOptions = {}): ISession {
  const id = options.id ?? generateSessionId();
  const now = Date.now();

  return {
    id,
    ui: options.initialUI ?? createDefaultUIState(),
    history: [],
    context: options.context ?? {},
    turnCount: 0,
  };
}

/**
 * Generates a unique session ID.
 */
export function generateSessionId(): string {
  return `sess_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
}

// ==========================================
// Session State Management
// ==========================================

/**
 * Updates the UI state of a session.
 */
export function updateSessionUI(
  session: ISession,
  root: IVirtualNode,
  focusedId?: string
): ISession {
  const now = Math.max(Date.now(), session.ui.lastUpdated + 1);
  return {
    ...session,
    ui: {
      root,
      focusedId: focusedId ?? session.ui.focusedId,
      theme: session.ui.theme,
      lastUpdated: now,
    },
    context: {
      ...session.context,
      lastActivity: now,
    },
  };
}

/**
 * Adds a message to the session history.
 */
export function addMessageToHistory(session: ISession, message: Message): ISession {
  return {
    ...session,
    history: [...session.history, message],
    context: {
      ...session.context,
      lastActivity: Date.now(),
    },
  };
}

/**
 * Creates a user message.
 */
export function createUserMessage(content: string): UserMessage {
  return {
    role: 'user',
    content,
    timestamp: Date.now(),
  };
}

/**
 * Creates an assistant message.
 */
export function createAssistantMessage(
  content: string,
  toolCalls?: Array<{ name: string; parameters: Record<string, any> }>
): AssistantMessage {
  return {
    role: 'assistant',
    content,
    timestamp: Date.now(),
    toolCalls,
  };
}

/**
 * Creates a tool result message.
 */
export function createToolMessage(toolName: string, result: unknown): ToolMessage {
  return {
    role: 'tool',
    toolName,
    result: result as any,
    timestamp: Date.now(),
  };
}

/**
 * Increments the turn counter in session.
 */
export function incrementTurn(session: ISession): ISession {
  return {
    ...session,
    turnCount: session.turnCount + 1,
    context: {
      ...session.context,
      lastActivity: Date.now(),
    },
  };
}

/**
 * Updates context values in a session.
 */
export function updateSessionContext(
  session: ISession,
  updates: Record<string, any>
): ISession {
  return {
    ...session,
    context: {
      ...session.context,
      ...updates,
      lastActivity: Date.now(),
    },
  };
}

// ==========================================
// History Formatting
// ==========================================

/**
 * Formats session history for inclusion in LLM prompts.
 */
export function formatHistoryForPrompt(
  session: ISession,
  maxMessages: number = 10
): string {
  const recentHistory = session.history.slice(-maxMessages);

  if (recentHistory.length === 0) {
    return 'No previous conversation.';
  }

  return recentHistory
    .map((msg) => {
      switch (msg.role) {
        case 'user':
          return `User: ${msg.content}`;
        case 'assistant':
          let text = `Assistant: ${msg.content}`;
          if (msg.toolCalls && msg.toolCalls.length > 0) {
            text +=
              '\n[Tool Calls: ' +
              msg.toolCalls.map((tc: { name: string; parameters: Record<string, any> }) => `${tc.name}(${JSON.stringify(tc.parameters)})`).join(', ') +
              ']';
          }
          return text;
        case 'tool':
          return `[Tool ${msg.toolName} result: ${JSON.stringify(msg.result)}]`;
        case 'system':
          return `[System: ${msg.content}]`;
        default:
          return `[Unknown message type]`;
      }
    })
    .join('\n\n');
}

/**
 * Converts session history to LangChain message format.
 */
export function historyToLangChainMessages(session: ISession): Array<{
  role: string;
  content: string;
}> {
  return session.history.map((msg) => {
    switch (msg.role) {
      case 'user':
        return { role: 'user', content: msg.content };
      case 'assistant':
        return { role: 'assistant', content: msg.content };
      case 'system':
        return { role: 'system', content: msg.content };
      case 'tool':
        return {
          role: 'tool',
          content: `Tool ${msg.toolName} result: ${JSON.stringify(msg.result)}`,
        };
      default:
        return { role: 'user', content: String(msg) };
    }
  });
}

// ==========================================
// In-Memory Session Store
// ==========================================

interface SessionEntry {
  session: ISession;
  expiresAt: number;
}

/**
 * Simple in-memory session store implementation.
 * Suitable for development and single-instance deployments.
 * Supports TTL (time-to-live) for automatic session expiration.
 */
export class InMemorySessionStore implements ISessionStore {
  private sessions: Map<string, SessionEntry> = new Map();
  private defaultTtlMs: number;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(defaultTtlMs: number = 3600000, cleanupIntervalMs: number = 60000) {
    // 1 hour default TTL, 1 minute default cleanup interval
    this.defaultTtlMs = defaultTtlMs;
    // Start periodic cleanup
    this.cleanupInterval = setInterval(() => {
      this.cleanupExpired();
    }, cleanupIntervalMs);
  }

  /**
   * Clean up resources and stop the cleanup interval.
   * Call this when the store is no longer needed.
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  async get(id: string): Promise<ISession | undefined> {
    const entry = this.sessions.get(id);
    if (!entry) return undefined;

    // Check if session has expired
    if (Date.now() > entry.expiresAt) {
      this.sessions.delete(id);
      return undefined;
    }

    return entry.session;
  }

  async save(session: ISession, ttlMs?: number): Promise<void> {
    this.sessions.set(session.id, {
      session,
      expiresAt: Date.now() + (ttlMs ?? this.defaultTtlMs),
    });
  }

  async delete(id: string): Promise<void> {
    this.sessions.delete(id);
  }

  async list(): Promise<string[]> {
    const now = Date.now();
    const validIds: string[] = [];

    // Clean up expired sessions while listing
    for (const [id, entry] of this.sessions.entries()) {
      if (now > entry.expiresAt) {
        this.sessions.delete(id);
      } else {
        validIds.push(id);
      }
    }

    return validIds;
  }

  /**
   * Get count of active (non-expired) sessions.
   */
  get count(): number {
    const now = Date.now();
    let count = 0;

    for (const entry of this.sessions.values()) {
      if (now <= entry.expiresAt) {
        count++;
      }
    }

    return count;
  }

  /**
   * Clear all sessions.
   */
  async clear(): Promise<void> {
    this.sessions.clear();
  }

  /**
   * Clean up expired sessions.
   * @returns Number of expired sessions removed
   */
  cleanupExpired(): number {
    const now = Date.now();
    let removed = 0;

    for (const [id, entry] of this.sessions.entries()) {
      if (now > entry.expiresAt) {
        this.sessions.delete(id);
        removed++;
      }
    }

    return removed;
  }
}

// ==========================================
// Session Manager
// ==========================================

/**
 * High-level session manager that combines factory and store operations.
 */
export class SessionManager {
  private store: ISessionStore;

  constructor(store?: ISessionStore) {
    this.store = store ?? new InMemorySessionStore();
  }

  /**
   * Create and store a new session.
   */
  async createSession(options?: SessionOptions): Promise<ISession> {
    const session = createSession(options);
    await this.store.save(session);
    return session;
  }

  /**
   * Get a session by ID.
   */
  async getSession(id: string): Promise<ISession | undefined> {
    return await this.store.get(id);
  }

  /**
   * Update session UI state.
   */
  async updateSessionUI(id: string, root: IVirtualNode): Promise<ISession> {
    const session = await this.getSession(id);
    if (!session) {
      throw new Error(`Session not found: ${id}`);
    }
    const updated = updateSessionUI(session, root);
    await this.store.save(updated);
    return updated;
  }

  /**
   * Add a message to session history.
   */
  async addMessage(id: string, message: Message): Promise<ISession> {
    const session = await this.getSession(id);
    if (!session) {
      throw new Error(`Session not found: ${id}`);
    }
    const updated = addMessageToHistory(session, message);
    await this.store.save(updated);
    return updated;
  }

  /**
   * Delete a session.
   */
  async deleteSession(id: string): Promise<void> {
    await this.store.delete(id);
  }

  /**
   * List all session IDs.
   */
  async listSessionIds(): Promise<string[]> {
    return await this.store.list();
  }

  /**
   * Get the underlying store.
   */
  getStore(): ISessionStore {
    return this.store;
  }
}
