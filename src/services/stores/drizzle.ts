/**
 * AIOS Drizzle Session Store
 *
 * SQLite-backed session storage using Drizzle ORM.
 */

import { eq, asc } from 'drizzle-orm';
import type { ISession } from '@/schemas/core';
import type { ISessionStore } from './base';
import type { Message } from '@/schemas/agent';
import { sessions, messages } from '@/db/schema';
import { getDatabase, initializeDatabase, isDatabaseInitialized } from '@/db';
import {
  sessionToDB,
  dbToSession,
  messageToDB,
  dbToMessage,
} from '@/services/kernel/mappers/db-mappers';

// ==========================================
// Error Handling Wrapper
// ==========================================

/**
 * Wraps a store method with consistent error handling.
 */
function withErrorHandling<TArgs extends any[], TReturn>(
  operation: string,
  fn: (...args: TArgs) => Promise<TReturn>
): (...args: TArgs) => Promise<TReturn> {
  return async (...args: TArgs) => {
    try {
      return await fn(...args);
    } catch (error) {
      console.error(`[DrizzleSessionStore] Error ${operation}:`, error);
      throw error;
    }
  };
}

// ==========================================
// Store Implementation
// ==========================================

/**
 * SQLite-backed session store using Drizzle ORM.
 */
export class DrizzleSessionStore implements ISessionStore {
  private db: ReturnType<typeof getDatabase>;
  private autoInit: boolean;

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

  get = withErrorHandling('getting session', async (id: string): Promise<ISession | undefined> => {
    const dbSession = await this.db.query.sessions.findFirst({
      where: eq(sessions.id, id),
    });

    if (!dbSession) {
      return undefined;
    }

    const dbMessages = await this.db.query.messages.findMany({
      where: eq(messages.sessionId, id),
      orderBy: [asc(messages.sequence)],
    });

    const history = dbMessages.map(dbToMessage);
    return dbToSession(dbSession, history);
  });

  save = withErrorHandling('saving session', async (session: ISession): Promise<void> => {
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

    const existingMessageCount = await this.db
      .select({ count: sessions.turnCount })
      .from(sessions)
      .where(eq(sessions.id, session.id))
      .then((rows) => rows[0]?.count ?? 0);

    const newMessages = session.history.slice(existingMessageCount);
    let sequence = existingMessageCount;

    for (const message of newMessages) {
      await this.db.insert(messages).values(messageToDB(message, session.id, sequence++));
    }
  });

  delete = withErrorHandling('deleting session', async (id: string): Promise<void> => {
    await this.db.delete(sessions).where(eq(sessions.id, id));
  });

  list = withErrorHandling('listing sessions', async (): Promise<string[]> => {
    const result = await this.db.select({ id: sessions.id }).from(sessions);
    return result.map((row) => row.id);
  });

  clear = withErrorHandling('clearing sessions', async (): Promise<void> => {
    await this.db.delete(messages);
    await this.db.delete(sessions);
  });

  /**
   * Get all sessions with their history.
   */
  getAllSessions = withErrorHandling('getting all sessions', async (): Promise<ISession[]> => {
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
  });

  /**
   * Get session count.
   */
  count = withErrorHandling('counting sessions', async (): Promise<number> => {
    const result = await this.db.select({ count: sessions.id }).from(sessions);
    return result.length;
  });
}
