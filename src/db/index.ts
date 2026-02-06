/**
 * AIOS Database Connection
 *
 * Drizzle ORM database connection and client setup.
 * Uses SQLite for local development and can be configured for other databases.
 */

import { drizzle } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import * as schema from './schema';

// ==========================================
// Database Configuration
// ==========================================

/**
 * Database configuration options
 */
export interface DatabaseConfig {
  /** Database file path (for SQLite) or connection string */
  url?: string;
  /** Enable verbose logging */
  verbose?: boolean;
}

// Default database path
const DEFAULT_DB_PATH = './data/aios.db';

// ==========================================
// Database Client
// ==========================================

let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;
let sqliteInstance: Database.Database | null = null;

/**
 * Initialize the database connection.
 * Creates the database file and tables if they don't exist.
 */
export function initializeDatabase(config: DatabaseConfig = {}): {
  db: ReturnType<typeof drizzle<typeof schema>>;
  sqlite: Database.Database;
} {
  const dbPath = config.url ?? process.env.DATABASE_URL ?? DEFAULT_DB_PATH;

  // Create SQLite connection
  const sqlite = new Database(dbPath);

  // Enable WAL mode for better concurrency
  sqlite.pragma('journal_mode = WAL');

  // Create Drizzle ORM instance
  const db = drizzle(sqlite, { schema });

  // Store instances
  dbInstance = db;
  sqliteInstance = sqlite;

  if (config.verbose) {
    console.log(`[Database] Connected to ${dbPath}`);
  }

  return { db, sqlite };
}

/**
 * Get the database instance.
 * Throws if the database hasn't been initialized.
 */
export function getDatabase(): ReturnType<typeof drizzle<typeof schema>> {
  if (!dbInstance) {
    throw new Error(
      'Database not initialized. Call initializeDatabase() first.'
    );
  }
  return dbInstance;
}

/**
 * Get the raw SQLite instance.
 * Throws if the database hasn't been initialized.
 */
export function getSQLite(): Database.Database {
  if (!sqliteInstance) {
    throw new Error(
      'Database not initialized. Call initializeDatabase() first.'
    );
  }
  return sqliteInstance;
}

/**
 * Check if the database has been initialized.
 */
export function isDatabaseInitialized(): boolean {
  return dbInstance !== null && sqliteInstance !== null;
}

/**
 * Close the database connection.
 */
export function closeDatabase(): void {
  if (sqliteInstance) {
    sqliteInstance.close();
    sqliteInstance = null;
    dbInstance = null;
  }
}

/**
 * Run migrations to create tables.
 * This is a simple implementation - for production, use proper migration files.
 */
export function runMigrations(): void {
  const sqlite = getSQLite();

  // Create sessions table
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL DEFAULT '{"type":"BOOT"}',
      energy REAL NOT NULL DEFAULT 100,
      heat REAL NOT NULL DEFAULT 0,
      load REAL NOT NULL DEFAULT 0,
      ui_state TEXT NOT NULL DEFAULT '{}',
      context TEXT NOT NULL DEFAULT '{}',
      turn_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
  `);

  // Create indexes for sessions
  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS sessions_updated_at_idx ON sessions(updated_at);
    CREATE INDEX IF NOT EXISTS sessions_mode_idx ON sessions(mode);
  `);

  // Create messages table
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      tool_calls TEXT,
      tool_name TEXT,
      tool_result TEXT,
      timestamp INTEGER NOT NULL DEFAULT (unixepoch()),
      sequence INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Create indexes for messages
  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS messages_session_id_idx ON messages(session_id);
    CREATE INDEX IF NOT EXISTS messages_timestamp_idx ON messages(timestamp);
    CREATE INDEX IF NOT EXISTS messages_sequence_idx ON messages(session_id, sequence);
  `);

  // Create metabolism_history table
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS metabolism_history (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      energy REAL NOT NULL,
      heat REAL NOT NULL,
      load REAL NOT NULL,
      cause TEXT NOT NULL DEFAULT 'unknown',
      tokens_consumed INTEGER DEFAULT 0,
      timestamp INTEGER NOT NULL DEFAULT (unixepoch())
    );
  `);

  // Create indexes for metabolism_history
  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS metabolism_session_id_idx ON metabolism_history(session_id);
    CREATE INDEX IF NOT EXISTS metabolism_timestamp_idx ON metabolism_history(timestamp);
  `);

  console.log('[Database] Migrations completed successfully');
}

// ==========================================
// Re-export schema
// ==========================================

export * from './schema';
