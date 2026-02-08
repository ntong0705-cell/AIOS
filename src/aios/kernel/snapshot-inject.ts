/**
 * Snapshot Injection for TML Perception Loop
 *
 * This module handles injecting the current terminal snapshot into the
 * LLM context, enabling the "perception loop" where the Agent can see
 * exactly what the user sees.
 */

import type { TMLMessage, IMetabolicImpact } from '../protocol/tml';
import type { ISession } from '../protocol/core';
import { getDiagnostics } from './diagnostics';

// ==========================================
// Types
// ==========================================

/**
 * LLM Message format for OpenAI/compatible APIs
 */
export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
}

// ==========================================
// Snapshot Injection
// ==========================================

import type { RefRegistry } from '../tml/ref-registry';

/**
 * Injects a terminal snapshot into the message list for the perception loop.
 * The snapshot is inserted after the system prompt (first message) and before
 * the conversation history.
 *
 * @param messages - Original message array
 * @param snapshot - The 30x20 ASCII snapshot to inject
 * @param registry - Optional RefRegistry for including active refs
 * @param session - Optional ISession to check debug mode
 * @param metabolicImpact - Optional metabolic impact data for debug output
 * @returns Modified message array with snapshot injected
 */
export function injectSnapshot(
  messages: LLMMessage[],
  snapshot: string | undefined,
  registry?: RefRegistry,
  session?: ISession,
  metabolicImpact?: IMetabolicImpact
): LLMMessage[] {
  if (!snapshot) return messages;

  // Build snapshot content with optional ACTIVE_REFS block
  let snapshotContent = `[SNAPSHOT]\n${formatSnapshot(snapshot)}\n`;

  // Add ACTIVE_REFS block if registry provided
  if (registry) {
    const refs = registry.getAll();
    if (refs.length > 0) {
      snapshotContent += '[ACTIVE_REFS]\n';
      for (const ref of refs) {
        snapshotContent += `${ref.id}: (${ref.x},${ref.y},${ref.width},${ref.height})\n`;
      }
      snapshotContent += '[/ACTIVE_REFS]\n';
    }
  }

  snapshotContent += '[/SNAPSHOT]';

  // SYSTEM_CONSOLE - always include TML_CLIP events (mandatory per spec)
  const logSnapshot = getDiagnostics().getLogSnapshot(5);
  const clipEvents = logSnapshot.events.filter(e => e.type === 'TML_CLIP');
  if (clipEvents.length > 0) {
    snapshotContent += '\n[SYSTEM_CONSOLE]\n';
    for (const event of clipEvents) {
      // Format: "CLIP: Box overflow 35/30 at (5,2)"
      const meta = event.metadata;
      if (meta && meta.component && meta.dimension) {
        snapshotContent += `CLIP: ${meta.component} ${meta.dimension} ${meta.requested}/${meta.available} at (${meta.x ?? 0},${meta.y ?? 0})\n`;
      } else {
        // Fallback for non-standard clip events
        const pos = event.metadata ? ` at (${event.metadata.x ?? 0},${event.metadata.y ?? 0})` : '';
        snapshotContent += `CLIP: ${event.message}${pos}\n`;
      }
    }
    snapshotContent += '[/SYSTEM_CONSOLE]';
  }

  // Add debug blocks if debug mode is enabled
  if (session?.mode && typeof session.mode === 'object' && 'debug' in session.mode && session.mode.debug === true) {
    // Debug: Include all log events (not just TML_CLIP)
    const nonClipEvents = logSnapshot.events.filter(e => e.type !== 'TML_CLIP');
    if (nonClipEvents.length > 0) {
      snapshotContent += '\n[DEBUG_CONSOLE]\n';
      for (const event of nonClipEvents) {
        const meta = event.metadata ? ` at (${event.metadata.x ?? event.metadata.path ?? ''})` : '';
        snapshotContent += `${event.severity}: ${event.message}${meta}\n`;
      }
      snapshotContent += '[/DEBUG_CONSOLE]';
    }

    // CONTEXT_AUDIT - token economy metrics
    const { getContextScanner } = require('./context-audit');
    const scanner = getContextScanner();
    const metrics = scanner.getCurrentMetrics();

    if (metrics) {
      snapshotContent += '\n[CONTEXT_AUDIT]\n';
      snapshotContent += `Pressure: ${(metrics.windowPressure * 100).toFixed(0)}% `;
      snapshotContent += `| Density: ${metrics.reasoningDensity.toFixed(1)} `;
      snapshotContent += `| Entropy: ${metrics.tagEntropy.toFixed(2)}\n`;

      if (metrics.alerts.length > 0) {
        snapshotContent += `Alerts: ${metrics.alerts.map((a: { type: string }) => a.type).join(', ')}\n`;
      }
      snapshotContent += '[/CONTEXT_AUDIT]';
    }

    // NEURAL_TRACE - recent traces with causality
    const traces = getDiagnostics()
      .getRecentEvents(5)
      .filter(e => e.metadata?.traceId);

    if (traces.length > 0) {
      snapshotContent += '\n[NEURAL_TRACE]\n';
      for (const trace of traces) {
        snapshotContent += `${trace.metadata!.traceId}: ${trace.type}`;
        if (trace.metadata!.impact) {
          snapshotContent += ` (${trace.metadata!.impact})`;
        }
        snapshotContent += '\n';
      }
      snapshotContent += '[/NEURAL_TRACE]';
    }

    // METABOLISM - metabolic impact data
    if (metabolicImpact) {
      snapshotContent += '\n[METABOLISM]\n';
      snapshotContent += `energyCost: ${metabolicImpact.energyCost.toFixed(2)}\n`;
      snapshotContent += `visualHeat: ${metabolicImpact.visualHeat.toFixed(2)}\n`;
      snapshotContent += `pixelDensity: ${metabolicImpact.pixelDensity.toFixed(2)}\n`;
      snapshotContent += `isHighDensity: ${metabolicImpact.isHighDensity}\n`;
      snapshotContent += `densityHeatPenalty: ${metabolicImpact.densityHeatPenalty.toFixed(2)}\n`;
      snapshotContent += `tokenCount: ${metabolicImpact.tokenCount}\n`;
      snapshotContent += '[/METABOLISM]';
    }
  }

  const snapshotMessage: LLMMessage = {
    role: 'system',
    content: snapshotContent,
  };

  // Insert after system prompt (index 0) if it exists, otherwise at start
  if (messages.length > 0 && messages[0].role === 'system') {
    return [
      messages[0], // system prompt
      snapshotMessage, // snapshot
      ...messages.slice(1), // rest
    ];
  }

  // No system prompt, insert at beginning
  return [snapshotMessage, ...messages];
}

/**
 * Formats a snapshot to fit within the 30x20 terminal constraints.
 * - Truncates to 20 lines max
   * - Truncates each line to 30 chars max
 * - Pads lines to exactly 30 characters for consistent formatting
 *
 * @param snapshot - Raw snapshot string
 * @returns Formatted snapshot string
 */
function formatSnapshot(snapshot: string): string {
  const lines = snapshot.split('\n').slice(0, 20);
  return lines.map(l => l.slice(0, 30).padEnd(30)).join('\n');
}

/**
 * Creates a perception snapshot block with metadata.
 * This is the full format used in prompts.
 *
 * @param snapshot - The 30x20 ASCII snapshot
 * @param turn - Current turn number
 * @returns Formatted perception block
 */
export function createPerceptionBlock(
  snapshot: string,
  turn: number
): string {
  const timestamp = Date.now();
  const formatted = formatSnapshot(snapshot);

  return `[SNAPSHOT] turn=${turn} ts=${timestamp}
${formatted}
[/SNAPSHOT]`;
}

/**
 * Extracts the snapshot content from a perception block.
 * Used for parsing LLM responses that may contain snapshots.
 *
 * @param block - The perception block string
 * @returns The extracted snapshot or undefined
 */
export function extractSnapshotFromBlock(block: string): string | undefined {
  const match = block.match(/\[SNAPSHOT\][\s\S]*?\n([\s\S]*?)\n?\[\/SNAPSHOT\]/);
  return match ? match[1].trim() : undefined;
}

// ==========================================
// Message Conversion
// ==========================================

/**
 * Converts TML messages to LLM messages for API calls.
 *
 * @param messages - TML message history
 * @returns LLM-compatible messages
 */
export function convertTMLMessagesToLLMMessages(
  messages: TMLMessage[]
): LLMMessage[] {
  return messages.map(msg => ({
    role: msg.role,
    content: msg.content,
  }));
}

/**
 * Adds a snapshot reference to a TML message.
 * This stores the snapshot that was visible when the message was sent.
 *
 * @param message - The TML message to annotate
 * @param snapshot - The snapshot to attach
 * @returns Updated message with snapshot
 */
export function attachSnapshotToMessage(
  message: TMLMessage,
  snapshot: string
): TMLMessage {
  return {
    ...message,
    snapshot: formatSnapshot(snapshot),
  };
}
