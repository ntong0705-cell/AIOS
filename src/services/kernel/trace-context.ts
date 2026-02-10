/**
 * Neural Trace Context for ANDT Causality Bridge
 *
 * Manages trace ID generation and propagation through the AIOS pipeline.
 * Enables linking TML_CLIP and VFS_DENIED events back to their originating
 * reasoning steps.
 */

/**
 * Trace context interface for causality tracking
 */
export interface ITraceContext {
  /** Full trace ID string (e.g., "turn-42-step-2-render") */
  traceId: string;

  /** Current turn count */
  turnCount: number;

  /** Step identifier within the turn */
  stepId: string;

  /** Create a child trace context for substeps */
  child(substep: string): ITraceContext;

  /** Convert to string representation */
  toString(): string;
}

/**
 * Trace context implementation for ANDT causality tracking.
 *
 * Generates trace IDs in the format: `turn-{turnCount}-step-{stepId}`
 * Supports child traces for substeps: `turn-{turnCount}-step-{stepId}-{substep}`
 *
 * @example
 * ```typescript
 * const trace = TraceContext.create(42, 'generate');
 * console.log(trace.traceId); // "turn-42-step-generate"
 *
 * const childTrace = trace.child('render');
 * console.log(childTrace.traceId); // "turn-42-step-generate-render"
 * ```
 */
export class TraceContext implements ITraceContext {
  constructor(
    public readonly turnCount: number,
    public readonly stepId: string
  ) {}

  /**
   * Get the full trace ID string.
   */
  get traceId(): string {
    return `turn-${this.turnCount}-step-${this.stepId}`;
  }

  /**
   * Create a child trace context for a substep.
   *
   * @param substep - Substep identifier to append
   * @returns New trace context with extended step ID
   */
  child(substep: string): ITraceContext {
    return new TraceContext(this.turnCount, `${this.stepId}-${substep}`);
  }

  /**
   * Convert to string representation (same as traceId).
   */
  toString(): string {
    return this.traceId;
  }

  /**
   * Factory method for creating root trace contexts.
   *
   * @param turnCount - Current turn number
   * @param step - Step identifier (e.g., 'generate', 'render', 'vfs')
   * @returns New trace context
   */
  static create(turnCount: number, step: string): ITraceContext {
    return new TraceContext(turnCount, step);
  }
}

/**
 * Create a trace context for a specific turn and step.
 * Convenience function equivalent to TraceContext.create().
 *
 * @param turnCount - Current turn number
 * @param step - Step identifier
 * @returns New trace context
 */
export function createTraceContext(turnCount: number, step: string): ITraceContext {
  return TraceContext.create(turnCount, step);
}
