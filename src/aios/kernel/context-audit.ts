/**
 * Context Auditor - Token Economy for ANDT Framework
 *
 * Tracks token usage efficiency and context window pressure
 * to prevent "Context Bloat" and monitor reasoning efficiency.
 */

import type { SystemLogEventType } from '../protocol/core';
import { logSystemEvent } from './diagnostics';

// ==========================================
// Configuration
// ==========================================

/** Default maximum context window size (tokens) */
export const DEFAULT_MAX_CONTEXT_TOKENS = 8192;

/** Window pressure threshold for CONTEXT_CRITICAL alert (0.0 - 1.0) */
export const WINDOW_PRESSURE_THRESHOLD = 0.8;

/** Target reasoning density threshold (reasoning / output tokens) */
export const REASONING_DENSITY_TARGET = 3.0;

/** Tag entropy threshold for HIGH_TAG_ENTROPY alert */
export const TAG_ENTROPY_THRESHOLD = 0.5;

/** Alert throttle interval in milliseconds (5 seconds) */
export const ALERT_THROTTLE_MS = 5000;

// ==========================================
// Types
// ==========================================

/**
 * Token counts for a single processing cycle
 */
export interface TokenCounts {
  /** Total tokens in the context window (input + history) */
  contextTokens: number;

  /** Tokens used for chain-of-thought / reasoning */
  reasoningTokens: number;

  /** Tokens in the final TML output */
  outputTokens: number;

  /** TML markup tag tokens */
  tagTokens: number;

  /** Visible ASCII characters in final output */
  visibleAsciiChars: number;
}

/**
 * Context alert for threshold violations
 */
export interface ContextAlert {
  type: 'CONTEXT_CRITICAL' | 'HIGH_REASONING_DENSITY' | 'HIGH_TAG_ENTROPY';
  severity: 'WARN' | 'ERROR';
  message: string;
  metric: string;
  value: number;
  threshold: number;
}

/**
 * Context audit metrics as defined by ANDT Protocol
 */
export interface ContextAuditMetrics {
  /** Current tokens / Max tokens (0.0 - 1.0+) */
  windowPressure: number;

  /** Reasoning tokens / Final TML tokens (target < 3.0) */
  reasoningDensity: number;

  /** TML tag tokens / Visible ASCII characters */
  tagEntropy: number;

  /** Raw token counts for detailed analysis */
  counts: TokenCounts;

  /** Timestamp of the audit */
  timestamp: number;

  /** Alert status based on thresholds */
  alerts: ContextAlert[];
}

/**
 * History entry for tracking trends
 */
export interface ContextAuditHistoryEntry {
  metrics: ContextAuditMetrics;
  turnId: number;
  sessionId: string;
}

// ==========================================
// Alert Configuration
// ==========================================

type AlertConfig = {
  type: ContextAlert['type'];
  severity: ContextAlert['severity'];
  threshold: number;
  message: (value: number) => string;
};

const ALERT_CONFIGS: AlertConfig[] = [
  {
    type: 'CONTEXT_CRITICAL',
    severity: 'ERROR',
    threshold: WINDOW_PRESSURE_THRESHOLD,
    message: (v) => `Context window pressure at ${(v * 100).toFixed(1)}%`,
  },
  {
    type: 'HIGH_REASONING_DENSITY',
    severity: 'WARN',
    threshold: REASONING_DENSITY_TARGET,
    message: (v) => `Reasoning density ${v.toFixed(2)} exceeds target ${REASONING_DENSITY_TARGET}`,
  },
  {
    type: 'HIGH_TAG_ENTROPY',
    severity: 'WARN',
    threshold: TAG_ENTROPY_THRESHOLD,
    message: (v) => `Tag entropy ${v.toFixed(2)} indicates markup-heavy output`,
  },
];

// ==========================================
// Metrics Calculator
// ==========================================

class MetricsCalculator {
  constructor(private maxContextTokens: number) {}

  getMaxTokens(): number {
    return this.maxContextTokens;
  }

  calculate(counts: TokenCounts): Omit<ContextAuditMetrics, 'timestamp' | 'alerts'> {
    return {
      windowPressure: counts.contextTokens / this.maxContextTokens,
      reasoningDensity: safeDivide(counts.reasoningTokens, counts.outputTokens),
      tagEntropy: safeDivide(counts.tagTokens, counts.visibleAsciiChars / 4),
      counts: { ...counts },
    };
  }
}

// ==========================================
// Alert Generator
// ==========================================

class AlertGenerator {
  generate(
    metrics: Pick<ContextAuditMetrics, 'windowPressure' | 'reasoningDensity' | 'tagEntropy'>
  ): ContextAlert[] {
    const metricValues: Record<ContextAlert['type'], number> = {
      CONTEXT_CRITICAL: metrics.windowPressure,
      HIGH_REASONING_DENSITY: metrics.reasoningDensity,
      HIGH_TAG_ENTROPY: metrics.tagEntropy,
    };

    return ALERT_CONFIGS
      .filter((config) => metricValues[config.type] > config.threshold)
      .map((config) => ({
        type: config.type,
        severity: config.severity,
        message: config.message(metricValues[config.type]),
        metric: config.type.toLowerCase().replace(/_(critical|density|entropy)/, '$1'),
        value: metricValues[config.type],
        threshold: config.threshold,
      }));
  }
}

// ==========================================
// Alert Throttler
// ==========================================

class AlertThrottler {
  private lastAlertTimestamps = new Map<string, number>();

  shouldThrottle(alertType: string): boolean {
    const lastTime = this.lastAlertTimestamps.get(alertType) ?? 0;
    return Date.now() - lastTime <= ALERT_THROTTLE_MS;
  }

  record(alertType: string): void {
    this.lastAlertTimestamps.set(alertType, Date.now());
  }
}

// ==========================================
// History Buffer
// ==========================================

class HistoryBuffer {
  private entries: ContextAuditHistoryEntry[] = [];

  constructor(private maxSize: number) {}

  add(entry: ContextAuditHistoryEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.maxSize) {
      this.entries.shift();
    }
  }

  getAll(): ContextAuditHistoryEntry[] {
    return [...this.entries];
  }

  getRecent(limit: number): ContextAuditHistoryEntry[] {
    return this.entries.slice(-limit);
  }

  getLatest(): ContextAuditHistoryEntry | null {
    return this.entries[this.entries.length - 1] ?? null;
  }
}

// ==========================================
// TML Analyzer
// ==========================================

class TMLAnalyzer {
  analyze(content: string): { tagTokens: number; visibleAscii: number; outputTokens: number } {
    const tagMatches = content.match(/<\/?[^>]+>/g) ?? [];
    const tagTokens = this.estimateTokens(tagMatches.join(''));

    const visibleContent = content.replace(/<[^>]*>/g, '');
    const visibleAscii = visibleContent.replace(/\s/g, '').length;

    return {
      tagTokens,
      visibleAscii,
      outputTokens: this.estimateTokens(content),
    };
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }
}

// ==========================================
// Utilities
// ==========================================

function safeDivide(numerator: number, denominator: number): number {
  return denominator > 0 ? numerator / denominator : 0;
}

function createEmptyCounts(): TokenCounts {
  return {
    contextTokens: 0,
    reasoningTokens: 0,
    outputTokens: 0,
    tagTokens: 0,
    visibleAsciiChars: 0,
  };
}

// ==========================================
// ContextScanner Class
// ==========================================

/**
 * Context Scanner for monitoring token economy and cognitive load.
 *
 * Implements the Context Auditor from the ANDT Protocol, tracking:
 * - WindowPressure: Current tokens / Max context window
 * - ReasoningDensity: Chain-of-thought tokens / Final TML tokens
 * - TagEntropy: Markup tokens / Visible ASCII characters
 *
 * @example
 * ```typescript
 * const scanner = getContextScanner();
 * scanner.startCycle('session-1', 5, 3500);
 * scanner.recordReasoningTokens(1200);
 * scanner.recordOutputTokens('<Box>...</Box>');
 * const metrics = scanner.completeCycle();
 * console.log(metrics.windowPressure); // 0.57
 * ```
 */
export class ContextScanner {
  private static instance: ContextScanner | null = null;

  private readonly calculator: MetricsCalculator;
  private readonly alertGenerator: AlertGenerator;
  private readonly alertThrottler: AlertThrottler;
  private readonly history: HistoryBuffer;
  private readonly tmlAnalyzer: TMLAnalyzer;

  private currentCounts: TokenCounts;
  private currentTurnId = 0;
  private currentSessionId = '';

  private constructor(options: { maxContextTokens?: number; maxHistorySize?: number } = {}) {
    const maxTokens = options.maxContextTokens ?? DEFAULT_MAX_CONTEXT_TOKENS;

    this.calculator = new MetricsCalculator(maxTokens);
    this.alertGenerator = new AlertGenerator();
    this.alertThrottler = new AlertThrottler();
    this.history = new HistoryBuffer(options.maxHistorySize ?? 50);
    this.tmlAnalyzer = new TMLAnalyzer();

    this.currentCounts = createEmptyCounts();
  }

  static getInstance(options?: { maxContextTokens?: number; maxHistorySize?: number }): ContextScanner {
    if (!ContextScanner.instance) {
      ContextScanner.instance = new ContextScanner(options);
    }
    return ContextScanner.instance;
  }

  static reset(): void {
    ContextScanner.instance = null;
  }

  // ==========================================
  // Token Counting Methods
  // ==========================================

  startCycle(sessionId: string, turnId: number, contextTokens: number): void {
    this.currentSessionId = sessionId;
    this.currentTurnId = turnId;
    this.currentCounts = createEmptyCounts();
    this.currentCounts.contextTokens = contextTokens;
  }

  recordReasoningTokens(tokens: number): void {
    this.currentCounts.reasoningTokens += tokens;
  }

  recordOutputTokens(tmlContent: string): void {
    const analysis = this.tmlAnalyzer.analyze(tmlContent);

    this.currentCounts.outputTokens = analysis.outputTokens;
    this.currentCounts.tagTokens = analysis.tagTokens;
    this.currentCounts.visibleAsciiChars = analysis.visibleAscii;
  }

  completeCycle(): ContextAuditMetrics {
    const partialMetrics = this.calculator.calculate(this.currentCounts);
    const alerts = this.alertGenerator.generate(partialMetrics);

    const metrics: ContextAuditMetrics = {
      ...partialMetrics,
      timestamp: Date.now(),
      alerts,
    };

    this.history.add({
      metrics,
      turnId: this.currentTurnId,
      sessionId: this.currentSessionId,
    });

    this.processAlerts(alerts);

    return metrics;
  }

  // ==========================================
  // Getters
  // ==========================================

  getCurrentMetrics(): ContextAuditMetrics | null {
    return this.history.getLatest()?.metrics ?? null;
  }

  getHistory(limit?: number): ContextAuditHistoryEntry[] {
    return limit ? this.history.getRecent(limit) : this.history.getAll();
  }

  getFormattedAudit(): string {
    const metrics = this.getCurrentMetrics();

    if (!metrics) {
      return '[CONTEXT_AUDIT]\nNo audit data available.\n[/CONTEXT_AUDIT]';
    }

    const lines = [
      '[CONTEXT_AUDIT]',
      `Window Pressure: ${(metrics.windowPressure * 100).toFixed(1)}% (${metrics.counts.contextTokens}/${this.calculator.getMaxTokens()} tokens)`,
      `Reasoning Density: ${metrics.reasoningDensity.toFixed(2)} (target < ${REASONING_DENSITY_TARGET})`,
      `Tag Entropy: ${metrics.tagEntropy.toFixed(2)}`,
      '',
      'Token Breakdown:',
      `  Context: ${metrics.counts.contextTokens}`,
      `  Reasoning: ${metrics.counts.reasoningTokens}`,
      `  Output: ${metrics.counts.outputTokens}`,
      `  Tags: ${metrics.counts.tagTokens}`,
      `  Visible ASCII: ${metrics.counts.visibleAsciiChars}`,
    ];

    if (metrics.alerts.length > 0) {
      lines.push('', 'Alerts:');
      for (const alert of metrics.alerts) {
        lines.push(`  [${alert.severity}] ${alert.type}: ${alert.message}`);
      }
    }

    lines.push('[/CONTEXT_AUDIT]');

    return lines.join('\n');
  }

  getAuditJSON(): object {
    return {
      maxContextTokens: this.calculator.getMaxTokens(),
      current: this.getCurrentMetrics(),
      history: this.getHistory(10),
    };
  }

  // ==========================================
  // Private Methods
  // ==========================================

  private processAlerts(alerts: ContextAlert[]): void {
    for (const alert of alerts) {
      if (this.alertThrottler.shouldThrottle(alert.type)) continue;

      this.alertThrottler.record(alert.type);
      logSystemEvent(
        alert.type as SystemLogEventType,
        alert.message,
        alert.severity,
        {
          metric: alert.metric,
          value: alert.value,
          threshold: alert.threshold,
          turnId: this.currentTurnId,
        }
      );
    }
  }
}

// ==========================================
// Convenience Export
// ==========================================

export function getContextScanner(): ContextScanner {
  return ContextScanner.getInstance();
}
