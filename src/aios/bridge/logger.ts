/**
 * AIOS Bridge Logger
 * File-based logging utility for debugging since stdout is occupied by UI.
 */

import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Log file path (project root)
const LOG_FILE = join(process.cwd(), 'aios-debug.log');

// Log levels
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

// Current log level (can be set via environment)
const CURRENT_LEVEL: LogLevel =
  (process.env.AIOS_LOG_LEVEL as LogLevel) || 'debug';

/**
 * Clear the log file at startup
 */
export function clearLog(): void {
  try {
    writeFileSync(LOG_FILE, '');
  } catch {
    // Silent fail - logging is not critical
  }
}

/**
 * Write a log entry to file
 */
function writeLog(level: LogLevel, message: string, ...args: unknown[]): void {
  // Check level
  if (LOG_LEVELS[level] < LOG_LEVELS[CURRENT_LEVEL]) {
    return;
  }

  const timestamp = new Date().toISOString();
  const argsStr =
    args.length > 0
      ? ' ' +
        args
          .map((arg) =>
            typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
          )
          .join(' ')
      : '';

  const line = `[${timestamp}] [${level.toUpperCase()}] ${message}${argsStr}\n`;

  try {
    appendFileSync(LOG_FILE, line);
  } catch {
    // Silent fail - logging is not critical
  }
}

/**
 * Logger interface
 */
export const logger = {
  debug: (message: string, ...args: unknown[]) =>
    writeLog('debug', message, ...args),
  info: (message: string, ...args: unknown[]) =>
    writeLog('info', message, ...args),
  warn: (message: string, ...args: unknown[]) =>
    writeLog('warn', message, ...args),
  error: (message: string, ...args: unknown[]) =>
    writeLog('error', message, ...args),
};

// Clear log on module load
clearLog();
logger.info('AIOS Bridge Logger initialized');
