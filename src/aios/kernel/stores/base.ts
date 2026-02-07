/**
 * AIOS Session Store Base Interface
 *
 * Defines the contract for session storage implementations.
 */

import type { ISession } from '../../protocol/core';

/**
 * Interface for session storage implementations.
 * Supports both in-memory and persistent storage.
 */
export interface ISessionStore {
  /**
   * Retrieves a session by ID.
   */
  get(id: string): Promise<ISession | undefined>;

  /**
   * Saves or updates a session.
   */
  save(session: ISession): Promise<void>;

  /**
   * Deletes a session by ID.
   */
  delete(id: string): Promise<void>;

  /**
   * Lists all session IDs.
   */
  list(): Promise<string[]>;

  /**
   * Clears all sessions.
   */
  clear(): Promise<void>;
}

/**
 * In-memory cache entry with expiration.
 */
export interface CacheEntry {
  session: ISession;
  lastAccessed: number;
}

/**
 * Cache configuration options.
 */
export interface CacheConfig {
  maxSize: number;
  ttlMs: number;
}

/**
 * Default cache configuration.
 */
export const DEFAULT_CACHE_CONFIG: CacheConfig = {
  maxSize: 100,
  ttlMs: 3600000, // 1 hour
};
