/**
 * AIOS In-Memory Session Store
 *
 * Non-persistent session storage with TTL support.
 */

import type { ISession } from '@/schemas/core';
import type { ISessionStore } from './base';
import { isValidSessionId } from '@/services/session/factory';

/**
 * In-memory session entry with expiration.
 */
interface SessionEntry {
  session: ISession;
  expiresAt: number;
}

/**
 * In-memory session store with TTL support.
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
