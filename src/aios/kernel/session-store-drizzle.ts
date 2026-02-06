/**
 * AIOS Drizzle Session Store
 *
 * SQLite-backed session store using Drizzle ORM.
 * This is a separate module to avoid mandatory database dependencies.
 * Import this only when database persistence is needed.
 */

import { v4 as uuidv4 } from 'uuid';
import { eq, desc, asc } from 'drizzle-orm';
import type { ISession, IUIState, SystemMode } from '../protocol/core';
import type { ISessionStore, Message } from './types';
import type { Session, Message as DBMessage } from '@/db/schema';
import { sessions, messages } from '@/db/schema';
import { getDatabase, initializeDatabase, isDatabaseInitialized } from '@/db';

// ==========================================
// Database Conversion Functions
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
    mode: JSON.parse(dbSession.mode) as SystemMode,
    metabolism: {
      energy: dbSession.energy,
      heat: dbSession.heat,
      load: dbSession.load,
    },
    ui: JSON.parse(dbSession.uiState) as IUIState,
    history,
    context: JSON.parse(dbSession.context),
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
        toolCalls: dbMessage.toolCalls ? JSON.parse(dbMessage.toolCalls) : undefined,
      };
    case 'tool':
      return {
        ...baseMessage,
        role: 'tool',
        toolName: dbMessage.toolName ?? 'unknown',
        result: dbMessage.toolResult ? JSON.parse(dbMessage.toolResult) : undefined,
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

// ==========================================
// Drizzle Session Store
// ==========================================

/**
 * SQLite-backed session store using Drizzle ORM.
 * Provides persistent storage for sessions and their history.
 *
 * @example
 * ```typescript
 * import { DrizzleSessionStore } from '@/aios/kernel/session-store-drizzle';
 * import { initializeDatabase } from '@/db';
 *
 * // Initialize database first
 * initializeDatabase({ url: './data/aios.db' });
 *
 * // Create store
 * const store = new DrizzleSessionStore();
 *
 * // Use store
 * const session = createSession();
 * await store.save(session);
 * ```
 */
export class DrizzleSessionStore implements ISessionStore {
  private db: ReturnType<typeof getDatabase>;
  private autoInit: boolean;

  /**
   * Creates a new DrizzleSessionStore.
   * @param autoInit - Whether to automatically initialize the database if not already initialized
   */
  constructor(autoInit: boolean = true) {
    this.autoInit = autoInit;
    this.db = this.getDB();
  }

  private getDB(): ReturnType<typeof getDatabase> {
    if (!isDatabaseInitialized()) {
      if (this.autoInit) {
        initializeDatabase();
      } else {
        throw new Error(
          'Database not initialized. Call initializeDatabase() first or set autoInit to true.'
        );
      }
    }
    return getDatabase();
  }

  async get(id: string): Promise<ISession | undefined> {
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
    try {
      // Upsert session
      await this.db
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

      // Save messages (only new ones)
      const existingMessageCount = await this.db
        .select({ count: sessions.turnCount })
        .from(sessions)
        .where(eq(sessions.id, session.id))
        .then(rows => rows[0]?.count ?? 0);

      const newMessages = session.history.slice(existingMessageCount);
      let sequence = existingMessageCount;

      for (const message of newMessages) {
        await this.db.insert(messages).values(messageToDB(message, session.id, sequence++));
      }
    } catch (error) {
      console.error('[DrizzleSessionStore] Error saving session:', error);
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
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
      return result.map(row => row.id);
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
