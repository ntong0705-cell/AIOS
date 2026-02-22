/**
 * AIOS Kernel Diagnostics System
 *
 * Singleton class managing system event logging and telemetry.
 * Uses a circular buffer for efficient memory usage.
 */

import type {
  SystemLogEvent,
  SystemLogEventType,
  TelemetryMetrics,
  SystemLogSnapshot,
} from '@/schemas/core';

// ==========================================
// Configuration
// ==========================================

const DEFAULT_BUFFER_SIZE = 50;
const DEFAULT_HISTORY_LENGTH = 10;

// ==========================================
// KernelDiagnostics Class
// ==========================================

export class KernelDiagnostics {
  private static instance: KernelDiagnostics | null = null;

  private eventBuffer: SystemLogEvent[] = [];
  private bufferSize: number;
  private eventIndex = 0;

  // Telemetry tracking
  private tagCount = 0;
  private asciiCount = 0;
  private pixelDensityHistory: number[] = [];
  private tokenInTime: number | null = null;
  private lastAnsiOutTime: number | null = null;

  private constructor(bufferSize = DEFAULT_BUFFER_SIZE) {
    this.bufferSize = bufferSize;
  }

  /**
   * Get the singleton instance.
   */
  static getInstance(bufferSize?: number): KernelDiagnostics {
    if (!KernelDiagnostics.instance) {
      KernelDiagnostics.instance = new KernelDiagnostics(bufferSize);
    }
    return KernelDiagnostics.instance;
  }

  /**
   * Reset the singleton (useful for testing).
   */
  static reset(): void {
    KernelDiagnostics.instance = null;
  }

  // ==========================================
  // Event Logging
  // ==========================================

  /**
   * Log a system event to the circular buffer.
   */
  logEvent(
    type: SystemLogEventType,
    message: string,
    severity: 'INFO' | 'WARN' | 'ERROR' = 'INFO',
    metadata?: SystemLogEvent['metadata']
  ): SystemLogEvent {
    const event: SystemLogEvent = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type,
      timestamp: Date.now(),
      severity,
      message,
      metadata,
    };

    // Circular buffer implementation
    if (this.eventBuffer.length < this.bufferSize) {
      this.eventBuffer.push(event);
    } else {
      this.eventBuffer[this.eventIndex] = event;
      this.eventIndex = (this.eventIndex + 1) % this.bufferSize;
    }

    return event;
  }

  /**
   * Get recent events (newest first).
   */
  getRecentEvents(count = 5): SystemLogEvent[] {
    const events = [...this.eventBuffer];
    // Reorder to put newest first if buffer has wrapped
    if (this.eventBuffer.length === this.bufferSize && this.eventIndex > 0) {
      const reordered = [
        ...events.slice(this.eventIndex),
        ...events.slice(0, this.eventIndex),
      ];
      return reordered.slice(-count).reverse();
    }
    return events.slice(-count).reverse();
  }

  /**
   * Get all events (oldest first).
   */
  getAllEvents(): SystemLogEvent[] {
    if (this.eventBuffer.length < this.bufferSize || this.eventIndex === 0) {
      return [...this.eventBuffer];
    }
    return [
      ...this.eventBuffer.slice(this.eventIndex),
      ...this.eventBuffer.slice(0, this.eventIndex),
    ];
  }

  /**
   * Get formatted log output for /sys/log.
   */
  getFormattedLogs(): string {
    const events = this.getAllEvents();
    if (events.length === 0) {
      return '[SYSTEM LOG]\nNo events recorded.\n[/SYSTEM LOG]';
    }

    const lines = events.map(e => {
      const time = new Date(e.timestamp).toISOString().split('T')[1].split('.')[0];
      const meta = e.metadata ? ` ${JSON.stringify(e.metadata)}` : '';
      return `[${time}] ${e.severity}: ${e.type} - ${e.message}${meta}`;
    });

    return ['[SYSTEM LOG]', ...lines, '[/SYSTEM LOG]'].join('\n');
  }

  /**
   * Get log snapshot for injection into LLM context.
   */
  getLogSnapshot(count = 5): SystemLogSnapshot {
    const events = this.getRecentEvents(count);
    const allEvents = this.getAllEvents();

    const eventCounts: Record<SystemLogEventType, number> = {
      TML_CLIP: 0,
      TML_PARSE_ERR: 0,
      TML_FLUSH: 0,
      VFS_DENIED: 0,
      METABOLIC_SPIKE: 0,
      METABOLIC_WARNING: 0,
      CONTEXT_CRITICAL: 0,
      HIGH_REASONING_DENSITY: 0,
      HIGH_TAG_ENTROPY: 0,
      SEMANTIC_PREFILTER_REPAIR: 0,
      SEMANTIC_PREFILTER_WARN: 0,
    };

    for (const e of allEvents) {
      eventCounts[e.type]++;
    }

    return {
      events,
      totalEvents: allEvents.length,
      eventCounts,
    };
  }

  // ==========================================
  // Telemetry Tracking
  // ==========================================

  /**
   * Record TML tag count for entropy calculation.
   */
  recordTagCount(count: number): void {
    this.tagCount = count;
  }

  /**
   * Record ASCII character count for entropy calculation.
   */
  recordAsciiCount(count: number): void {
    this.asciiCount = count;
  }

  /**
   * Increment tag count by 1.
   */
  incrementTagCount(): void {
    this.tagCount++;
  }

  /**
   * Add to ASCII character count.
   */
  addAsciiCount(count: number): void {
    this.asciiCount += count;
  }

  /**
   * Record pixel density for a tick.
   */
  recordPixelDensity(density: number): void {
    this.pixelDensityHistory.push(density);
    if (this.pixelDensityHistory.length > DEFAULT_HISTORY_LENGTH) {
      this.pixelDensityHistory.shift();
    }
  }

  /**
   * Mark token input time for latency tracking.
   */
  markTokenIn(): void {
    this.tokenInTime = Date.now();
  }

  /**
   * Mark ANSI output time and calculate latency.
   */
  markAnsiOut(): number | null {
    this.lastAnsiOutTime = Date.now();
    if (this.tokenInTime) {
      return this.lastAnsiOutTime - this.tokenInTime;
    }
    return null;
  }

  /**
   * Get current telemetry metrics.
   */
  getTelemetry(): TelemetryMetrics {
    const totalChars = this.tagCount + this.asciiCount;
    const ratio = totalChars > 0 ? this.tagCount / totalChars : 0;

    return {
      executionEntropy: {
        tagCount: this.tagCount,
        asciiCount: this.asciiCount,
        ratio: Math.min(1, ratio),
      },
      pixelDensityHistory: [...this.pixelDensityHistory],
      latencyTrace:
        this.tokenInTime && this.lastAnsiOutTime
          ? {
              tokenInTime: this.tokenInTime,
              ansiOutTime: this.lastAnsiOutTime,
              latencyMs: this.lastAnsiOutTime - this.tokenInTime,
            }
          : null,
    };
  }

  /**
   * Get formatted telemetry for /sys/telemetry.
   */
  getFormattedTelemetry(): string {
    const t = this.getTelemetry();
    return `[TELEMETRY]
Execution Entropy:
  Tags: ${t.executionEntropy.tagCount}
  ASCII: ${t.executionEntropy.asciiCount}
  Ratio: ${(t.executionEntropy.ratio * 100).toFixed(2)}%

Pixel Density History (last ${t.pixelDensityHistory.length} ticks):
${t.pixelDensityHistory.map((d, i) => `  [${i}] ${(d * 100).toFixed(1)}%`).join('\n') || '  No data'}

Latency Trace:
  ${t.latencyTrace
    ? `Token-in: ${new Date(t.latencyTrace.tokenInTime).toISOString()}
  ANSI-out: ${new Date(t.latencyTrace.ansiOutTime).toISOString()}
  Latency: ${t.latencyTrace.latencyMs}ms`
    : 'No latency data recorded'}
[/TELEMETRY]`;
  }

  /**
   * Reset telemetry counters (call at start of new render cycle).
   */
  resetTelemetry(): void {
    this.tagCount = 0;
    this.asciiCount = 0;
    this.tokenInTime = null;
    this.lastAnsiOutTime = null;
  }

  /**
   * Clear all diagnostics data.
   */
  clear(): void {
    this.eventBuffer = [];
    this.eventIndex = 0;
    this.resetTelemetry();
    this.pixelDensityHistory = [];
  }
}

// ==========================================
// Convenience Exports
// ==========================================

export function getDiagnostics(): KernelDiagnostics {
  return KernelDiagnostics.getInstance();
}

export function logSystemEvent(
  type: SystemLogEventType,
  message: string,
  severity?: 'INFO' | 'WARN' | 'ERROR',
  metadata?: SystemLogEvent['metadata']
): SystemLogEvent {
  return KernelDiagnostics.getInstance().logEvent(type, message, severity, metadata);
}

// ==========================================
// TML Diagnostics Wiring
// ==========================================

import { setTMLDiagnostics } from '@/services/tml/diagnostics-sink';

/**
 * Wire the kernel diagnostics singleton into TML's diagnostics sink.
 * Call this once at startup (e.g., from KernelBridge constructor).
 */
export function wireTMLDiagnostics(): void {
  setTMLDiagnostics(KernelDiagnostics.getInstance());
}
