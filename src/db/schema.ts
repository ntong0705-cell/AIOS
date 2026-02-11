/**
 * AIOS Database Schema
 *
 * Drizzle ORM schema definitions for AIOS session persistence.
 * Stores session state, metabolism metrics, and conversation history.
 */

import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// ==========================================
// Sessions Table
// ==========================================

/**
 * Main sessions table storing AIOS session state.
 * Includes metabolism metrics (energy, heat, load) and system mode.
 */
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),

    // System mode stored as JSON: { type: 'ROOT' | 'APP' | 'INTERRUPT' | 'BOOT', ... }
    mode: text('mode').notNull().default('{"type":"BOOT"}'),

    // Metabolism metrics
    energy: real('energy').notNull().default(100),
    heat: real('heat').notNull().default(0),
    load: real('load').notNull().default(0),

    // UI state stored as JSON
    uiState: text('ui_state').notNull().default('{}'),

    // Context stored as JSON
    context: text('context').notNull().default('{}'),

    // Turn counter
    turnCount: integer('turn_count').notNull().default(0),

    // Timestamps
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => ({
    updatedAtIdx: index('sessions_updated_at_idx').on(table.updatedAt),
    modeIdx: index('sessions_mode_idx').on(table.mode),
  })
);

// ==========================================
// Messages Table
// ==========================================

/**
 * Conversation history for each session.
 * Stores user, assistant, tool, and system messages.
 */
export const messages = sqliteTable(
  'messages',
  {
    id: text('id').primaryKey(),

    // Foreign key to sessions table
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),

    // Message role: 'user' | 'assistant' | 'tool' | 'system' | 'developer'
    role: text('role').notNull(),

    // Message content
    content: text('content').notNull().default(''),

    // Tool calls (for assistant messages) stored as JSON
    toolCalls: text('tool_calls'),

    // Tool name (for tool messages)
    toolName: text('tool_name'),

    // Tool result (for tool messages) stored as JSON
    toolResult: text('tool_result'),

    // Timestamp
    timestamp: integer('timestamp', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),

    // Message sequence number for ordering
    sequence: integer('sequence').notNull().default(0),
  },
  (table) => ({
    sessionIdIdx: index('messages_session_id_idx').on(table.sessionId),
    timestampIdx: index('messages_timestamp_idx').on(table.timestamp),
    sequenceIdx: index('messages_sequence_idx').on(table.sessionId, table.sequence),
  })
);

// ==========================================
// Metabolism History Table
// ==========================================

/**
 * Tracks metabolism changes over time for analytics.
 */
export const metabolismHistory = sqliteTable(
  'metabolism_history',
  {
    id: text('id').primaryKey(),

    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),

    // Metrics at this point in time
    energy: real('energy').notNull(),
    heat: real('heat').notNull(),
    load: real('load').notNull(),

    // What caused this change
    cause: text('cause').notNull().default('unknown'),

    // Token consumption that triggered this change
    tokensConsumed: integer('tokens_consumed').default(0),

    // Timestamp
    timestamp: integer('timestamp', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => ({
    sessionIdIdx: index('metabolism_session_id_idx').on(table.sessionId),
    timestampIdx: index('metabolism_timestamp_idx').on(table.timestamp),
  })
);

// ==========================================
// Type Exports
// ==========================================

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;

export type MetabolismHistory = typeof metabolismHistory.$inferSelect;
export type NewMetabolismHistory = typeof metabolismHistory.$inferInsert;
