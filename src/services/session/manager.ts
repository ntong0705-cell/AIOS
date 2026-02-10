/**
 * AIOS Session Manager
 *
 * High-level session manager that combines factory and store operations.
 */

import type { ISession, IVirtualNode } from '@/schemas/core';
import type { ISessionStore } from '@/services/stores/base';
import type { SessionOptions, Message } from '@/schemas/agent';
import { InMemorySessionStore } from '@/services/stores/memory';
import { createSession } from './factory';
import { addMessageToHistory, updateSessionUI } from './mutations';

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
