/**
 * Types for the AIOS Agent-Native DevTool (ANDT) SDK.
 */

/**
 * Performance metrics for the agent's cognitive load.
 * Maps to /sys/debug/context_audit
 */
export interface ContextAudit {
  /** Current tokens / Max context window (0.0 - 1.0) */
  windowPressure: number;
  /** (Reasoning Tokens) / (Final TML Tokens) */
  reasoningDensity: number;
  /** (TML Tag Tokens) / (Visible ASCII Characters) */
  tagEntropy?: number;
}

/**
 * Reasoning trace mapping high-level logic to physical side-effects.
 * Maps to /sys/debug/neural_trace
 */
export interface NeuralTrace {
  traceId: string;
  type: string;
  causality: string;
  impact: string;
  timestamp: number;
}

/**
 * Economic efficiency metrics.
 * Maps to /sys/debug/metabolic_roi
 */
export interface MetabolicROI {
  /** (Successful Syscalls + Rendered Pixels) / (Energy Consumed) */
  roi: number;
  energy: number;
  renderedPixels: number;
  telemetry?: any;
}

/**
 * Result of a TML simulation.
 * Maps to EXEC_SYS(debug, dry_run, ...)
 */
export interface SimulationReport {
  snapshot: string;
  pixelDensity: number;
  visualHeat: number;
  clipPoints: Array<{x: number, y: number}>;
  tokenCost: number;
}
