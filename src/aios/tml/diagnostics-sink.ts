/**
 * TML Diagnostics Sink
 *
 * Defines a diagnostics interface for TML rendering, decoupling TML
 * from the kernel diagnostics singleton. The kernel wires the real
 * implementation at startup via setTMLDiagnostics().
 */

/** Severity levels for diagnostic events */
type Severity = 'INFO' | 'WARN' | 'ERROR';

/**
 * Interface that TML uses for diagnostic reporting.
 * Mirrors the subset of KernelDiagnostics needed by TML.
 */
export interface DiagnosticsSink {
  logEvent(
    type: string,
    message: string,
    severity?: Severity,
    metadata?: Record<string, unknown>
  ): void;
  addAsciiCount(count: number): void;
  incrementTagCount(): void;
  recordPixelDensity(density: number): void;
}

// ==========================================
// No-op Sink (default before kernel wires)
// ==========================================

const noopSink: DiagnosticsSink = {
  logEvent() {},
  addAsciiCount() {},
  incrementTagCount() {},
  recordPixelDensity() {},
};

let currentSink: DiagnosticsSink = noopSink;

/**
 * Get the current TML diagnostics sink.
 * Returns a no-op sink until the kernel wires the real one.
 */
export function getTMLDiagnostics(): DiagnosticsSink {
  return currentSink;
}

/**
 * Set the TML diagnostics sink. Called by kernel at startup.
 */
export function setTMLDiagnostics(sink: DiagnosticsSink): void {
  currentSink = sink;
}
