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

  private maxContextTokens: number;

  // Current cycle tracking
  private currentCounts: TokenCounts;
  private currentTurnId: number = 0;
  private currentSessionId: string = '';

  // Historical data (circular buffer)
  private history: ContextAuditHistoryEntry[];
  private readonly maxHistorySize: number;

  // Alert tracking to prevent duplicate logs
  private lastAlertTimestamps: Map<string, number> = new Map();

  private constructor(options: {
    maxContextTokens?: number;
    maxHistorySize?: number;
  } = {}) {
    this.maxContextTokens = options.maxContextTokens ?? DEFAULT_MAX_CONTEXT_TOKENS;
    this.maxHistorySize = options.maxHistorySize ?? 50;
    this.currentCounts = this.createEmptyCounts();
    this.history = [];
  }

  /**
   * Get the singleton instance.
   */
  static getInstance(options?: {
    maxContextTokens?: number;
    maxHistorySize?: number;
  }): ContextScanner {
    if (!ContextScanner.instance) {
      ContextScanner.instance = new ContextScanner(options);
    }
    return ContextScanner.instance;
  }

  /**
   * Reset the singleton (useful for testing).
   */
  static reset(): void {
    ContextScanner.instance = null;
  }

  // ==========================================
  // Token Counting Methods
  // ==========================================

  /**
   * Start a new audit cycle for a session turn.
   * Call this at the beginning of agent processing.
   *
   * @param sessionId - Unique session identifier
   * @param turnId - Current turn number
   * @param contextTokens - Estimated tokens in the context window
   */
  startCycle(sessionId: string, turnId: number, contextTokens: number): void {
    this.currentSessionId = sessionId;
    this.currentTurnId = turnId;
    this.currentCounts = this.createEmptyCounts();
    this.currentCounts.contextTokens = contextTokens;
  }

  /**
   * Record tokens used for reasoning/chain-of-thought.
   * Call this when receiving reasoning tokens from LLM.
   *
   * @param tokens - Number of reasoning tokens to record
   */
  recordReasoningTokens(tokens: number): void {
    this.currentCounts.reasoningTokens += tokens;
  }

  /**
   * Record final output tokens (TML content).
   * Call this when TML output is complete.
   *
   * @param tmlContent - The final TML markup string
   */
  recordOutputTokens(tmlContent: string): void {
    const tokens = this.estimateTokens(tmlContent);
    this.currentCounts.outputTokens = tokens;

    // Calculate tag tokens and visible ASCII
    const { tagTokens, visibleAscii } = this.analyzeTMLContent(tmlContent);
    this.currentCounts.tagTokens = tagTokens;
    this.currentCounts.visibleAsciiChars = visibleAscii;
  }

  /**
   * Complete the audit cycle and calculate metrics.
   * Returns the computed metrics and triggers alerts if needed.
   *
   * @returns Complete context audit metrics
   */
  completeCycle(): ContextAuditMetrics {
    const metrics = this.calculateMetrics();

    // Store in history
    this.history.push({
      metrics,
      turnId: this.currentTurnId,
      sessionId: this.currentSessionId,
    });

    // Trim history if needed
    if (this.history.length > this.maxHistorySize) {
      this.history.shift();
    }

    // Check thresholds and emit alerts
    this.checkAlerts(metrics);

    return metrics;
  }

  // ==========================================
  // Metrics Calculation
  // ==========================================

  /**
   * Calculate all context audit metrics.
   */
  private calculateMetrics(): ContextAuditMetrics {
    const counts = { ...this.currentCounts };

    // Window Pressure: Current / Max
    const windowPressure = counts.contextTokens / this.maxContextTokens;

    // Reasoning Density: Reasoning / Output (avoid div by zero)
    const reasoningDensity = counts.outputTokens > 0
      ? counts.reasoningTokens / counts.outputTokens
      : 0;

    // Tag Entropy: Tag tokens / Visible ASCII (avoid div by zero)
    // Normalize: tokens are ~4 chars, so divide visible by 4 for token equivalence
    const visibleTokenEquivalent = counts.visibleAsciiChars / 4;
    const tagEntropy = visibleTokenEquivalent > 0
      ? counts.tagTokens / visibleTokenEquivalent
      : 0;

    const alerts = this.generateAlerts(windowPressure, reasoningDensity, tagEntropy);

    return {
      windowPressure,
      reasoningDensity,
      tagEntropy,
      counts,
      timestamp: Date.now(),
      alerts,
    };
  }

  /**
   * Generate alerts based on threshold violations.
   */
  private generateAlerts(
    windowPressure: number,
    reasoningDensity: number,
    tagEntropy: number
  ): ContextAlert[] {
    const alerts: ContextAlert[] = [];

    if (windowPressure > WINDOW_PRESSURE_THRESHOLD) {
      alerts.push({
        type: 'CONTEXT_CRITICAL',
        severity: 'ERROR',
        message: `Context window pressure at ${(windowPressure * 100).toFixed(1)}%`,
        metric: 'windowPressure',
        value: windowPressure,
        threshold: WINDOW_PRESSURE_THRESHOLD,
      });
    }

    if (reasoningDensity > REASONING_DENSITY_TARGET) {
      alerts.push({
        type: 'HIGH_REASONING_DENSITY',
        severity: 'WARN',
        message: `Reasoning density ${reasoningDensity.toFixed(2)} exceeds target ${REASONING_DENSITY_TARGET}`,
        metric: 'reasoningDensity',
        value: reasoningDensity,
        threshold: REASONING_DENSITY_TARGET,
      });
    }

    if (tagEntropy > TAG_ENTROPY_THRESHOLD) {
      alerts.push({
        type: 'HIGH_TAG_ENTROPY',
        severity: 'WARN',
        message: `Tag entropy ${tagEntropy.toFixed(2)} indicates markup-heavy output`,
        metric: 'tagEntropy',
        value: tagEntropy,
        threshold: TAG_ENTROPY_THRESHOLD,
      });
    }

    return alerts;
  }

  // ==========================================
  // Alert Handling
  // ==========================================

  /**
   * Check metrics against thresholds and log alerts to diagnostics.
   */
  private checkAlerts(metrics: ContextAuditMetrics): void {
    for (const alert of metrics.alerts) {
      const lastAlertTime = this.lastAlertTimestamps.get(alert.type) ?? 0;
      const timeSinceLastAlert = Date.now() - lastAlertTime;

      // Throttle alerts: max once per interval per type
      if (timeSinceLastAlert > ALERT_THROTTLE_MS) {
        this.lastAlertTimestamps.set(alert.type, Date.now());

        // Log to diagnostics system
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
  // Token Estimation
  // ==========================================

  /**
   * Estimate token count from text.
   * Uses ~4 characters per token as a rough estimate.
   *
   * @param text - Text to estimate
   * @returns Estimated token count
   */
  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  /**
   * Analyze TML content to extract tag tokens and visible ASCII.
   *
   * @param content - TML markup string
   * @returns Tag tokens and visible ASCII counts
   */
  private analyzeTMLContent(content: string): { tagTokens: number; visibleAscii: number } {
    // Match all XML-style tags
    const tagMatches = content.match(/<\/?[^>]+>/g) ?? [];
    const tagText = tagMatches.join('');
    const tagTokens = this.estimateTokens(tagText);

    // Remove tags to get visible content
    const visibleContent = content.replace(/<[^>]*>/g, '');
    const visibleAscii = visibleContent.replace(/\s/g, '').length;

    return { tagTokens, visibleAscii };
  }

  // ==========================================
  // Getters
  // ==========================================

  /**
   * Get the current (most recent) metrics.
   *
   * @returns Current metrics or null if no cycle completed
   */
  getCurrentMetrics(): ContextAuditMetrics | null {
    if (this.history.length === 0) return null;
    return this.history[this.history.length - 1].metrics;
  }

  /**
   * Get historical metrics for trend analysis.
   *
   * @param limit - Maximum number of entries to return
   * @returns Array of history entries
   */
  getHistory(limit?: number): ContextAuditHistoryEntry[] {
    if (limit) {
      return this.history.slice(-limit);
    }
    return [...this.history];
  }

  /**
   * Get formatted audit report for VFS endpoint.
   *
   * @returns Formatted string for display
   */
  getFormattedAudit(): string {
    const metrics = this.getCurrentMetrics();

    if (!metrics) {
      return '[CONTEXT_AUDIT]\nNo audit data available.\n[/CONTEXT_AUDIT]';
    }

    const lines = [
      '[CONTEXT_AUDIT]',
      `Window Pressure: ${(metrics.windowPressure * 100).toFixed(1)}% (${metrics.counts.contextTokens}/${this.maxContextTokens} tokens)`,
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

  /**
   * Get JSON format for programmatic access.
   *
   * @returns Object with max tokens, current metrics, and history
   */
  getAuditJSON(): object {
    const metrics = this.getCurrentMetrics();
    return {
      maxContextTokens: this.maxContextTokens,
      current: metrics,
      history: this.getHistory(10),
    };
  }

  // ==========================================
  // Helpers
  // ==========================================

  private createEmptyCounts(): TokenCounts {
    return {
      contextTokens: 0,
      reasoningTokens: 0,
      outputTokens: 0,
      tagTokens: 0,
      visibleAsciiChars: 0,
    };
  }
}

// ==========================================
// Convenience Exports
// ==========================================

/**
 * Get the global ContextScanner instance.
 *
 * @returns Singleton ContextScanner instance
 */
export function getContextScanner(): ContextScanner {
  return ContextScanner.getInstance();
}
