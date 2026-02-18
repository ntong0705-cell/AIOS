/**
 * TML Unified Rendering Pipeline
 *
 * Single entry point for all TML rendering operations.
 * Consolidates ServerRenderer's manual ANSI string concatenation with
 * TML parser's AnsiBuffer approach.
 */

import { AnsiBuffer } from './ansi-buffer';
import { SimulationBuffer } from './simulation-buffer';
import { parseTML } from './parser';
import { renderNodeTree, type RenderBuffer } from './tags';
import { registerStyleRenderers } from './style-renderers';
import { TERMINAL, calculateVisualHeat, calculatePixelDensity, METABOLISM, isHighDensity } from '@/schemas/constants';
import { safeJsonParse } from '@/lib/utils';
import type { DryRunReport } from '@/schemas/core';
import type { IMetabolicImpact } from '@/schemas/tml';
import type { IRenderTMLAction, IExecSysAction } from '@/schemas/tml';

/**
 * Render result containing all output formats
 */
export interface RenderResult {
  /** ANSI-encoded string with color codes */
  ansi: string;
  /** Clean ASCII snapshot (no color codes) */
  snapshot: string;
  /** Pixel density ratio (0.0 - 1.0) */
  pixelDensity: number;
  /** Visual heat score (0 - 100) */
  visualHeat: number;
  /** Trace ID used during rendering (if provided) */
  traceId?: string;
  /** Clip events that occurred during rendering */
  clipEvents?: Array<{
    x: number;
    y: number;
    message: string;
  }>;
  /** Full metabolic impact data with energy costs and heat metrics */
  metabolicImpact: IMetabolicImpact;
}

/**
 * Options for TML rendering
 */
export interface RenderOptions {
  /** Terminal width (default: TERMINAL.WIDTH) */
  width?: number;
  /** Terminal height (default: TERMINAL.HEIGHT) */
  height?: number;
  /** Dry-run mode: simulate without side effects */
  dryRun?: boolean;
  /** Optional trace ID for causality tracking */
  traceId?: string;
}

/**
 * Configuration for render pipeline execution
 */
interface RenderConfig {
  width: number;
  height: number;
  isDryRun: boolean;
  traceId: string | undefined;
}

/**
 * Calculate metabolic impact from rendering parameters.
 * Centralizes visual heat, energy cost, and density calculations.
 */
function calculateMetabolicImpact(
  tmlMarkup: string,
  pixelDensity: number
): IMetabolicImpact {
  const tokenCount = estimateTokenCost(tmlMarkup);
  const visualHeat = calculateVisualHeat(tokenCount, pixelDensity);
  const highDensity = isHighDensity(pixelDensity);

  return {
    visualHeat,
    energyCost: (tokenCount * METABOLISM.TOKEN_WEIGHT) + (pixelDensity * 100 * METABOLISM.PIXEL_WEIGHT),
    tokenCount,
    pixelDensity,
    isHighDensity: highDensity,
    densityHeatPenalty: highDensity ? METABOLISM.HIGH_DENSITY_HEAT_PENALTY : 0,
  };
}

/**
 * Create buffer based on render configuration.
 * Separates buffer instantiation from high-level render logic.
 */
function createBuffer(config: RenderConfig): RenderBuffer {
  if (config.isDryRun) {
    return new SimulationBuffer(config.width, config.height);
  }
  return new AnsiBuffer(config.width, config.height, config.traceId);
}

/**
 * Execute core render pipeline: parse TML and render to buffer.
 * Pure rendering logic without metrics calculation.
 */
function executeRenderPipeline(
  buffer: RenderBuffer,
  tmlMarkup: string,
  traceId: string | undefined
): void {
  registerStyleRenderers();
  const nodes = parseTML(tmlMarkup);
  renderNodeTree(buffer, nodes, traceId ? { traceId } : undefined);
}

/**
 * Extract clip events from simulation buffer.
 */
function extractClipEvents(buffer: RenderBuffer): RenderResult['clipEvents'] {
  if (buffer instanceof SimulationBuffer) {
    return buffer.getClipEvents().map(e => ({
      x: e.x ?? 0,
      y: e.y ?? 0,
      message: e.message,
    }));
  }
  return undefined;
}

/**
 * Build render result from buffer and configuration.
 */
function buildRenderResult(
  buffer: RenderBuffer,
  tmlMarkup: string,
  config: RenderConfig
): RenderResult {
  const pixelDensity = buffer.calculatePixelDensity();
  const metabolicImpact = calculateMetabolicImpact(tmlMarkup, pixelDensity);

  if (config.isDryRun) {
    return {
      ansi: '',
      snapshot: '',
      pixelDensity,
      visualHeat: metabolicImpact.visualHeat,
      traceId: config.traceId,
      clipEvents: extractClipEvents(buffer),
      metabolicImpact,
    };
  }

  buffer.recordPixelDensity();

  return {
    ansi: buffer.render(),
    snapshot: buffer.snapshot(),
    pixelDensity,
    visualHeat: metabolicImpact.visualHeat,
    traceId: config.traceId,
    metabolicImpact,
  };
}

/**
 * Unified TML render function - single entry point for all rendering.
 *
 * This function consolidates the rendering pipeline:
 * 1. Initialize buffer (AnsiBuffer or SimulationBuffer) with terminal dimensions
 * 2. Register all style renderers
 * 3. Parse TML markup
 * 4. Render to buffer
 * 5. Calculate metrics
 *
 * @param tmlMarkup - TML markup string to render
 * @param options - Optional rendering options (width, height, dryRun, traceId)
 * @returns Render result with ANSI, snapshot, and metrics
 * @throws Error if TML parsing fails
 *
 * @example
 * ```typescript
 * const result = renderTML('<Box title="Hello">World</Box>');
 * console.log(result.ansi);        // ANSI-encoded output
 * console.log(result.snapshot);    // Clean ASCII
 * console.log(result.pixelDensity); // 0.15
 * console.log(result.visualHeat);   // 25
 *
 * // Dry-run simulation
 * const simResult = renderTML('<Box>...</Box>', { dryRun: true });
 * ```
 */
export function renderTML(tmlMarkup: string, options?: RenderOptions): RenderResult {
  const config: RenderConfig = {
    width: options?.width ?? TERMINAL.WIDTH,
    height: options?.height ?? TERMINAL.HEIGHT,
    isDryRun: options?.dryRun ?? false,
    traceId: options?.traceId,
  };

  const buffer = createBuffer(config);
  executeRenderPipeline(buffer, tmlMarkup, config.traceId);

  return buildRenderResult(buffer, tmlMarkup, config);
}

// Note: Use renderTML(tmlMarkup, { width, height }) for custom dimensions
// Note: Use renderTML(tmlMarkup).ansi for quick ANSI output

// ==========================================
// Dry-Run Simulation
// ==========================================

/**
 * Dry-run simulation for TML validation.
 * Uses renderTML with dryRun option to detect potential issues.
 */
export function simulateTML(
  tmlMarkup: string,
  options?: { width?: number; height?: number }
): DryRunReport {
  const width = options?.width ?? TERMINAL.WIDTH;
  const height = options?.height ?? TERMINAL.HEIGHT;

  try {
    const result = renderTML(tmlMarkup, { width, height, dryRun: true });
    const clipEvents = result.clipEvents ?? [];
    const estimatedTokens = estimateTokenCost(tmlMarkup);

    return {
      valid: clipEvents.length === 0,
      clipPoints: clipEvents.map(e => ({
        location: `(${e.x},${e.y})`,
        type: 'LAYOUT_OVERFLOW',
        message: e.message,
        severity: 'WARN',
      })),
      metrics: {
        estimatedTokenCost: estimatedTokens,
        visualHeat: result.visualHeat,
        pixelDensity: result.pixelDensity,
        wouldBeWrites: result.metabolicImpact.tokenCount,
      },
      summary: generateSimulationSummary(clipEvents, result.visualHeat, estimatedTokens),
    };
  } catch (error) {
    return {
      valid: false,
      clipPoints: [{
        location: 'parse',
        type: 'PARSE_ERROR',
        message: error instanceof Error ? error.message : String(error),
        severity: 'ERROR',
      }],
      metrics: {
        estimatedTokenCost: estimateTokenCost(tmlMarkup),
        visualHeat: 0,
        pixelDensity: 0,
        wouldBeWrites: 0,
      },
      summary: `Parse error: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Estimate token cost based on TML markup complexity.
 *
 * @param tmlMarkup - TML markup string
 * @returns Estimated token count
 */
function estimateTokenCost(tmlMarkup: string): number {
  const safeMarkup = typeof tmlMarkup === 'string' ? tmlMarkup : '';
  // Rough estimation: 1 token per 4 characters for TML
  const baseTokens = Math.ceil(safeMarkup.length / 4);

  // Count tags (each tag has overhead)
  const tagCount = (safeMarkup.match(/<[a-zA-Z]/g) || []).length;
  const tagOverhead = tagCount * 2;

  return baseTokens + tagOverhead;
}

/**
 * Generate human-readable summary for simulation.
 *
 * @param clipEvents - Detected clip events
 * @param visualHeat - Calculated visual heat
 * @param estimatedTokens - Estimated token cost
 * @returns Summary string
 */
function generateSimulationSummary(
  clipEvents: Array<{ message: string }>,
  visualHeat: number,
  estimatedTokens: number
): string {
  const issues = clipEvents.length;

  if (issues === 0 && visualHeat < 50) {
    return 'TML layout is optimal. No clipping detected, visual heat is low.';
  }

  const parts: string[] = [];
  if (issues > 0) parts.push(`${issues} potential clip point${issues > 1 ? 's' : ''} detected`);
  if (visualHeat > 70) parts.push(`high visual heat (${visualHeat.toFixed(1)})`);
  if (estimatedTokens > 500) parts.push(`high token cost (~${estimatedTokens})`);

  return parts.length > 0 ? `Warning: ${parts.join(', ')}.` : 'TML layout acceptable.';
}

// ==========================================
// TML Response Extraction
// ==========================================

interface SystemFrame {
  thought?: string;
  chat?: string;
  ui?: string;
  action?: unknown;
}

function tryParseJsonObject(response: string): unknown | undefined {
  const trimmed = response.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return safeJsonParse<unknown>(trimmed) ?? undefined;
  }

  const match = trimmed.match(/\{[\s\S]*\}/);
  if (!match) return undefined;

  return safeJsonParse<unknown>(match[0]) ?? undefined;
}

export function extractSystemFrameFromResponse(response: string): SystemFrame | undefined {
  const parsed = tryParseJsonObject(response);
  if (!parsed || typeof parsed !== 'object') return undefined;

  const frame = parsed as Record<string, unknown>;
  const ui = typeof frame.ui === 'string' ? frame.ui : undefined;
  const chat = typeof frame.chat === 'string' ? frame.chat : undefined;
  const thought = typeof frame.thought === 'string' ? frame.thought : undefined;

  if (!ui && !chat && !thought) return undefined;

  return {
    ui,
    chat,
    thought,
    action: frame.action,
  };
}

/**
 * Extracts TML markup from an LLM response.
 * Handles various formats:
 * - Explicit <Box>...</Box> tags
 * - JSON action format: { type: "RENDER_TML", payload: { tml: "..." } }
 * - Plain text (wrapped in Box)
 *
 * @param response - Raw LLM response string
 * @returns Extracted TML markup
 */
export function extractTMLFromResponse(response: string): string {
  // Stage 0: Strip <tml>...</tml> wrapper if present
  const tmlWrapperMatch = response.match(/^[\s]*<tml[^>]*>([\s\S]*)<\/tml>[\s]*$/i);
  if (tmlWrapperMatch) {
    response = tmlWrapperMatch[1].trim();
  }

  const systemFrame = extractSystemFrameFromResponse(response);
  if (systemFrame?.ui) {
    // Also strip <tml> wrapper from the ui field
    const uiTmlMatch = systemFrame.ui.match(/^[\s]*<tml[^>]*>([\s\S]*)<\/tml>[\s]*$/i);
    return uiTmlMatch ? uiTmlMatch[1].trim() : systemFrame.ui;
  }

  // Try to extract JSON action format first
  const jsonMatch = response.match(/\{[\s\S]*"type"\s*:\s*"RENDER_TML"[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const action = JSON.parse(jsonMatch[0]) as IRenderTMLAction;
      if (action.payload?.tml) {
        return action.payload.tml;
      }
    } catch {
      // JSON parse failed, continue to other formats
    }
  }

  // Try to extract <Box>...</Box> or other TML tags
  const tmlMatch = response.match(/<(Box|Text|Slot)[\s\S]*?<\/\1>/);
  if (tmlMatch) {
    return tmlMatch[0];
  }

  // Try to extract self-closing tags
  const selfClosingMatch = response.match(/<(Box|Text|Slot)[^>]*\/>/);
  if (selfClosingMatch) {
    return selfClosingMatch[0];
  }

  // Default: wrap plain text in a Box and escape HTML-like characters
  const content = response.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  
  if (!content.trim()) {
    return '<Box border="single"><Text>No response</Text></Box>';
  }

  return `<Box border="single">${content.trim()}</Box>`;
}

/**
 * Extracts EXEC_SYS action from LLM response if present.
 *
 * @param response - Raw LLM response string
 * @returns EXEC_SYS action or undefined
 */
export function extractExecSysFromResponse(response: string): IExecSysAction | undefined {
  const jsonMatch = response.match(/\{[\s\S]*"type"\s*:\s*"EXEC_SYS"[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const action = JSON.parse(jsonMatch[0]) as IExecSysAction;
      if (action.type === 'EXEC_SYS' && action.payload?.command) {
        return action;
      }
    } catch {
      // JSON parse failed
    }
  }
  return undefined;
}
