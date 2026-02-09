import pino from 'pino';

/**
 * AIOS Central Logger
 * 
 * Uses pino for high-performance structured logging.
 * In development, it uses pino-pretty for human-readable output.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: process.env.NODE_ENV === 'development' 
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      }
    : undefined,
});

// Helper for component-specific logging
export const createLogger = (moduleName: string) => logger.child({ module: moduleName });

export default logger;
