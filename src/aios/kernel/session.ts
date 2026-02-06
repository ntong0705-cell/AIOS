/**
 * AIOS Session Management
 *
 * Handles session state creation, updates, and persistence.
 * Sessions maintain conversation history, UI state, and context between turns.
 */

import { v4 as uuidv4 } from 'uuid';
import type { ISession, IUIState, IVirtualNode, SystemMode } from '../protocol/core';
import type {
  SessionOptions,
  ISessionStore,
  Message,
  UserMessage,
  AssistantMessage,
  ToolMessage,
} from './types';
import {
  getDatabase,
  initializeDatabase,
  isDatabaseInitialized,
} from '../../db';
import { sessions, messages, type Session, type Message as DBMessage } from '../../db/schema';
import { eq, asc } from 'drizzle-orm';

// ==========================================
// Session ID Validation
// ==========================================

/**
 * Regex pattern for valid session IDs.
 * Format: sess_[16 hex characters]
 */
const SESSION_ID_PATTERN = /^sess_[a-f0-9]{16}$/;

/**
 * Validates a session ID format to prevent SQL injection.
 * @param id - The session ID to validate
 * @returns true if valid, false otherwise
 */
export function isValidSessionId(id: string): boolean {
  return SESSION_ID_PATTERN.test(id);
}

/**
 * Sanitizes context updates to prevent prototype pollution.
 * Removes dangerous keys like __proto__, constructor, prototype.
 * @param updates - The updates object to sanitize
 * @returns Sanitized updates object
 */
function sanitizeContextUpdates(updates: Record<string, any>): Record<string, any> {
  const dangerousKeys = ['__proto__', 'constructor', 'prototype'];
  const sanitized: Record<string, any> = {};

  for (const [key, value] of Object.entries(updates)) {
    if (!dangerousKeys.includes(key)) {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

// ==========================================
// Safe JSON Parsing Utilities
// ==========================================

/**
 * Safely parses JSON with a fallback value.
 * @param jsonString - The JSON string to parse
 * @param fallback - The fallback value if parsing fails
 * @returns The parsed value or fallback
 */
function safeJsonParse<T>(jsonString: string | null | undefined, fallback: T): T {
  if (!jsonString) return fallback;
  try {
    return JSON.parse(jsonString) as T;
  } catch {
    return fallback;
  }
}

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
 * Default metabolism state.
 */
export function createDefaultMetabolism() {
  return {
    energy: 100,  // 0-100, Token budget / metabolism
    heat: 0,      // Reasoning density
    load: 0,      // Context/VDOM complexity
  };
}

/**
 * Default system mode.
 */
export function createDefaultSystemMode(): SystemMode {
  return { type: 'BOOT' };
}

/**
 * Creates a new session with unique ID and initial state.
 */
export function createSession(options: SessionOptions = {}): ISession {
  const id = options.id ?? generateSessionId();
  const now = Date.now();

  return {
    id,
    mode: options.mode ?? createDefaultSystemMode(),
    metabolism: options.metabolism ?? createDefaultMetabolism(),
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

// ==========================================
// Metabolism Management
// ==========================================

/**
 * Updates the metabolism state of a session.
 */
export function updateMetabolism(
  session: ISession,
  updates: Partial<ISession['metabolism']>
): ISession {
  return {
    ...session,
    metabolism: {
      ...session.metabolism,
      ...updates,
    },
    context: {
      ...session.context,
      lastActivity: Date.now(),
    },
  };
}

/**
 * Consumes energy based on token usage.
 * Each token consumes 0.1 energy.
 */
export function consumeEnergy(session: ISession, tokens: number): ISession {
  const energyConsumed = tokens * 0.1;
  const newEnergy = Math.max(0, session.metabolism.energy - energyConsumed);

  return updateMetabolism(session, { energy: newEnergy });
}

/**
 * Increases heat based on reasoning density.
 * Each turn adds 5 heat, capped at 100.
 */
export function increaseHeat(session: ISession, amount: number = 5): ISession {
  const newHeat = Math.min(100, session.metabolism.heat + amount);
  return updateMetabolism(session, { heat: newHeat });
}

/**
 * Updates the cognitive load based on context complexity.
 */
export function updateLoad(session: ISession, load: number): ISession {
  return updateMetabolism(session, { load });
}

/**
 * Checks if the session has run out of energy.
 */
export function isEnergyDepleted(session: ISession): boolean {
  return session.metabolism.energy <= 0;
}

/**
 * Forces the session into INTERRUPT mode when energy is depleted.
 */
export function forceInterruptMode(
  session: ISession,
  priority: number = 1,
  message: string = 'Energy depleted. System interrupted.',
  origin: string = 'metabolism'
): ISession {
  return {
    ...session,
    mode: {
      type: 'INTERRUPT',
      priority,
      message,
      origin,
    },
    context: {
      ...session.context,
      lastActivity: Date.now(),
    },
  };
}

/**
 * Updates the system mode.
 */
export function updateSystemMode(session: ISession, mode: SystemMode): ISession {
  return {
    ...session,
    mode,
    context: {
      ...session.context,
      lastActivity: Date.now(),
    },
  };
}

/**
 * Updates context values in a session.
 * Sanitizes updates to prevent prototype pollution attacks.
 */
export function updateSessionContext(
  session: ISession,
  updates: Record<string, any>
): ISession {
  // Sanitize updates to prevent prototype pollution
  const sanitizedUpdates = sanitizeContextUpdates(updates);

  return {
    ...session,
    context: {
      ...session.context,
      ...sanitizedUpdates,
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
    // Validate session ID format to prevent injection attacks
    if (!isValidSessionId(id)) {
      return undefined;
    }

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
    // Validate session ID format before saving
    if (!isValidSessionId(session.id)) {
      throw new Error(`Invalid session ID format: ${session.id}`);
    }

    this.sessions.set(session.id, {
      session,
      expiresAt: Date.now() + (ttlMs ?? this.defaultTtlMs),
    });
  }

  async delete(id: string): Promise<void> {
    // Validate session ID format before deleting
    if (!isValidSessionId(id)) {
      return;
    }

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

// ==========================================
// Drizzle Session Store (SQLite Persistence)
// ==========================================

/**
 * Converts an ISession to a database session record.
 */
function sessionToDB(session: ISession): Session {
  return {
    id: session.id,
    mode: JSON.stringify(session.mode),
    energy: session.metabolism?.energy ?? 100,
    heat: session.metabolism?.heat ?? 0,
    load: session.metabolism?.load ?? 0,
    uiState: JSON.stringify(session.ui),
    context: JSON.stringify(session.context),
    turnCount: session.turnCount,
    createdAt: new Date(session.context?.createdAt ?? Date.now()),
    updatedAt: new Date(),
  };
}

/**
 * Converts a database session record to an ISession.
 */
function dbToSession(dbSession: Session, history: Message[] = []): ISession {
  return {
    id: dbSession.id,
    mode: safeJsonParse<SystemMode>(dbSession.mode, { type: 'BOOT' }),
    metabolism: {
      energy: dbSession.energy,
      heat: dbSession.heat,
      load: dbSession.load,
    },
    ui: safeJsonParse<IUIState>(dbSession.uiState, createDefaultUIState()),
    history,
    context: safeJsonParse<Record<string, any>>(dbSession.context, {}),
    turnCount: dbSession.turnCount,
  };
}

/**
 * Converts a Message to a database message record.
 */
function messageToDB(message: Message, sessionId: string, sequence: number): DBMessage {
  return {
    id: `msg_${uuidv4().replace(/-/g, '').slice(0, 16)}`,
    sessionId,
    role: message.role,
    content: message.content ?? '',
    toolCalls: message.role === 'assistant' && 'toolCalls' in message
      ? JSON.stringify(message.toolCalls)
      : null,
    toolName: message.role === 'tool' && 'toolName' in message
      ? message.toolName
      : null,
    toolResult: message.role === 'tool' && 'result' in message
      ? JSON.stringify(message.result)
      : null,
    timestamp: new Date(message.timestamp),
    sequence,
  };
}

/**
 * Converts a database message record to a Message.
 */
function dbToMessage(dbMessage: DBMessage): Message {
  const baseMessage = {
    role: dbMessage.role as 'user' | 'assistant' | 'tool' | 'system',
    timestamp: dbMessage.timestamp.getTime(),
  };

  switch (dbMessage.role) {
    case 'user':
      return {
        ...baseMessage,
        role: 'user',
        content: dbMessage.content,
      };
    case 'assistant':
      return {
        ...baseMessage,
        role: 'assistant',
        content: dbMessage.content,
        toolCalls: safeJsonParse(dbMessage.toolCalls, undefined),
      };
    case 'tool':
      return {
        ...baseMessage,
        role: 'tool',
        toolName: dbMessage.toolName ?? 'unknown',
        result: safeJsonParse(dbMessage.toolResult, undefined),
      };
    case 'system':
      return {
        ...baseMessage,
        role: 'system',
        content: dbMessage.content,
      };
    default:
      return {
        ...baseMessage,
        role: 'user',
        content: dbMessage.content,
      };
  }
}

/**
 * SQLite-backed session store using Drizzle ORM.
 * Provides persistent storage for sessions and their history.
 */
export class DrizzleSessionStore implements ISessionStore {
  private _db: ReturnType<typeof getDatabase> | null = null;
  private autoInit: boolean;

  /**
   * Creates a new DrizzleSessionStore.
   * @param autoInit - Whether to automatically initialize the database if not already initialized
   */
  constructor(autoInit: boolean = true) {
    this.autoInit = autoInit;
    // Note: _db is lazily initialized via the db getter
  }

  /**
   * Gets the database instance, initializing it if necessary.
   * Uses lazy initialization to avoid errors during construction.
   */
  private get db(): ReturnType<typeof getDatabase> {
    if (!this._db) {
      if (!isDatabaseInitialized()) {
        if (this.autoInit) {
          initializeDatabase();
        } else {
          throw new Error(
            'Database not initialized. Call initializeDatabase() first or set autoInit to true.'
          );
        }
      }
      this._db = getDatabase();
    }
    return this._db;
  }

  async get(id: string): Promise<ISession | undefined> {
    // Validate session ID format to prevent SQL injection
    if (!isValidSessionId(id)) {
      return undefined;
    }

    try {
      // Get session from database
      const dbSession = await this.db.query.sessions.findFirst({
        where: eq(sessions.id, id),
      });

      if (!dbSession) {
        return undefined;
      }

      // Get messages for this session
      const dbMessages = await this.db.query.messages.findMany({
        where: eq(messages.sessionId, id),
        orderBy: [asc(messages.sequence)],
      });

      const history = dbMessages.map(dbToMessage);

      return dbToSession(dbSession, history);
    } catch (error) {
      console.error('[DrizzleSessionStore] Error getting session:', error);
      throw error;
    }
  }

  async save(session: ISession): Promise<void> {
    // Validate session ID format before saving
    if (!isValidSessionId(session.id)) {
      throw new Error(`Invalid session ID format: ${session.id}`);
    }

    try {
      // Use a transaction to prevent race conditions
      await this.db.transaction(async (tx) => {
        // Upsert session
        await tx
          .insert(sessions)
          .values(sessionToDB(session))
          .onConflictDoUpdate({
            target: sessions.id,
            set: {
              mode: JSON.stringify(session.mode),
              energy: session.metabolism?.energy ?? 100,
              heat: session.metabolism?.heat ?? 0,
              load: session.metabolism?.load ?? 0,
              uiState: JSON.stringify(session.ui),
              context: JSON.stringify(session.context),
              turnCount: session.turnCount,
              updatedAt: new Date(),
            },
          });

        // Get existing message count within the transaction
        const existingCountResult = await tx
          .select({ count: sessions.turnCount })
          .from(sessions)
          .where(eq(sessions.id, session.id));

        const existingMessageCount = existingCountResult[0]?.count ?? 0;

        // Save only new messages
        const newMessages = session.history.slice(existingMessageCount);
        let sequence = existingMessageCount;

        for (const message of newMessages) {
          await tx.insert(messages).values(messageToDB(message, session.id, sequence++));
        }

        // Update turn count to match history length
        await tx
          .update(sessions)
          .set({ turnCount: session.history.length })
          .where(eq(sessions.id, session.id));
      });
    } catch (error) {
      console.error('[DrizzleSessionStore] Error saving session:', error);
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    // Validate session ID format before deleting
    if (!isValidSessionId(id)) {
      return;
    }

    try {
      // Messages will be cascade deleted
      await this.db.delete(sessions).where(eq(sessions.id, id));
    } catch (error) {
      console.error('[DrizzleSessionStore] Error deleting session:', error);
      throw error;
    }
  }

  async list(): Promise<string[]> {
    try {
      const result = await this.db.select({ id: sessions.id }).from(sessions);
      // Filter only valid session IDs
      return result.map(row => row.id).filter(isValidSessionId);
    } catch (error) {
      console.error('[DrizzleSessionStore] Error listing sessions:', error);
      throw error;
    }
  }

  async clear(): Promise<void> {
    try {
      await this.db.delete(messages);
      await this.db.delete(sessions);
    } catch (error) {
      console.error('[DrizzleSessionStore] Error clearing sessions:', error);
      throw error;
    }
  }

  /**
   * Get all sessions with their history.
   */
  async getAllSessions(): Promise<ISession[]> {
    try {
      const dbSessions = await this.db.select().from(sessions);

      const sessionsWithHistory: ISession[] = [];
      for (const dbSession of dbSessions) {
        // Validate session ID before processing
        if (!isValidSessionId(dbSession.id)) {
          continue;
        }

        const dbMessages = await this.db.query.messages.findMany({
          where: eq(messages.sessionId, dbSession.id),
          orderBy: [asc(messages.sequence)],
        });
        sessionsWithHistory.push(dbToSession(dbSession, dbMessages.map(dbToMessage)));
      }

      return sessionsWithHistory;
    } catch (error) {
      console.error('[DrizzleSessionStore] Error getting all sessions:', error);
      throw error;
    }
  }

  /**
   * Get session count.
   */
  async count(): Promise<number> {
    try {
      const result = await this.db
        .select({ count: sessions.id })
        .from(sessions);
      return result.length;
    } catch (error) {
      console.error('[DrizzleSessionStore] Error counting sessions:', error);
      throw error;
    }
  }
}
