export class MetabolicExhaustionError extends Error {
  readonly timeoutMs: number;
  readonly context: string;
  readonly timestamp: Date;

  constructor(context: string, timeoutMs: number = 15000) {
    super(`Operation "${context}" timed out after ${timeoutMs}ms`);

    this.name = 'MetabolicExhaustionError';
    this.context = context;
    this.timeoutMs = timeoutMs;
    this.timestamp = new Date();

    // Maintain proper stack trace for where the error was thrown (V8 only)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, MetabolicExhaustionError);
    }
  }
}
