/**
 * Snapshot Injection for TML Perception Loop
 *
 * This module handles injecting the current terminal snapshot into the
 * LLM context, enabling the "perception loop" where the Agent can see
 * exactly what the user sees.
 */

import type { TMLMessage, IMetabolicImpact } from '@/schemas/tml';
import type { ISession } from '@/schemas/core';
import { getDiagnostics } from './diagnostics';
import { getContextScanner } from './context-audit';

// ==========================================
// Types
// ==========================================

/**
 * LLM Message format for OpenAI/compatible APIs
 */
export type LLMContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail?: 'low' | 'high' | 'auto' } }
  | { type: 'input_audio'; input_audio: { data: string; format: 'wav' | 'mp3' } }
  | { type: 'file'; file: { file_id?: string; filename?: string; data?: string } }
  | { type: string; [key: string]: unknown };

export interface LLMMessage {
  role: 'developer' | 'system' | 'user' | 'assistant' | 'tool';
  content: string | LLMContentPart[];
  tool_call_id?: string;
}

// ==========================================
// Snapshot Injection
// ==========================================

import type { RefRegistry } from '@/services/tml/ref-registry';

/**
 * Injects a terminal snapshot into the message list for the perception loop.
 * To support Prefix Caching, the snapshot should ideally be placed at the
 * end of the message list or attached to the final message.
 *
 * @param messages - Original message array
 * @param snapshot - The 30x20 ASCII snapshot to inject
 * @param registry - Optional RefRegistry for including active refs
 * @param session - Optional ISession to check debug mode
 * @param metabolicImpact - Optional metabolic impact data for debug output
 * @param position - Injection position ('start' after system, or 'end'). Defaults to 'end' for caching.
 * @returns Modified message array with snapshot injected
 */
export function injectSnapshot(
  messages: LLMMessage[],
  snapshot: string | undefined,
  registry?: RefRegistry,
  session?: ISession,
  metabolicImpact?: IMetabolicImpact,
  position: 'start' | 'end' = 'start'
): LLMMessage[] {
  if (!snapshot) return messages;

  // Build snapshot content
  let snapshotContent = `\n\n[PERCEPTION_LOOP_CONTEXT]\n`;
  snapshotContent += `[SNAPSHOT]\n${formatSnapshot(snapshot)}\n[/SNAPSHOT]`;

  // Add ACTIVE_REFS block if registry provided
  if (registry) {
    const refs = registry.getAll();
    if (refs.length > 0) {
      snapshotContent += '\n[ACTIVE_REFS]\n';
      for (const ref of refs) {
        snapshotContent += `${ref.id}: (${ref.x},${ref.y},${ref.width},${ref.height})\n`;
      }
      snapshotContent += '[/ACTIVE_REFS]\n';
    }
  }

  // SYSTEM_CONSOLE - always include TML_CLIP events
  const logSnapshot = getDiagnostics().getLogSnapshot(5);
  const clipEvents = logSnapshot.events.filter(e => e.type === 'TML_CLIP');
  if (clipEvents.length > 0) {
    snapshotContent += '\n[SYSTEM_CONSOLE]\n';
    for (const event of clipEvents) {
      const meta = event.metadata;
      if (meta && meta.component && meta.dimension) {
        snapshotContent += `CLIP: ${meta.component} ${meta.dimension} ${meta.requested}/${meta.available} at (${meta.x ?? 0},${meta.y ?? 0})\n`;
      } else {
        const pos = event.metadata ? ` at (${event.metadata.x ?? 0},${event.metadata.y ?? 0})` : '';
        snapshotContent += `CLIP: ${event.message}${pos}\n`;
      }
    }
    snapshotContent += '[/SYSTEM_CONSOLE]';
  }

  // Add debug blocks if debug mode is enabled
  if (session?.mode && typeof session.mode === 'object' && 'debug' in session.mode && session.mode.debug === true) {
    const nonClipEvents = logSnapshot.events.filter(e => e.type !== 'TML_CLIP');
    if (nonClipEvents.length > 0) {
      snapshotContent += '\n[DEBUG_CONSOLE]\n';
      for (const event of nonClipEvents) {
        snapshotContent += `${event.severity}: ${event.message}\n`;
      }
      snapshotContent += '[/DEBUG_CONSOLE]';
    }

    const scanner = getContextScanner();
    const metrics = scanner.getCurrentMetrics();
    if (metrics) {
      snapshotContent += `\n[CONTEXT_AUDIT] Pressure: ${(metrics.windowPressure * 100).toFixed(0)}% | Density: ${metrics.reasoningDensity.toFixed(1)}\n`;
    }

    if (metabolicImpact) {
      snapshotContent += '\n[METABOLISM]\n';
      snapshotContent += `visualHeat: ${metabolicImpact.visualHeat.toFixed(2)} | energyCost: ${metabolicImpact.energyCost.toFixed(2)}\n`;
      snapshotContent += '[/METABOLISM]';
    }
  }

  snapshotContent += `\n[/PERCEPTION_LOOP_CONTEXT]`;

  const snapshotMessage: LLMMessage = {
    role: 'system',
    content: snapshotContent,
  };

  if (position === 'start') {
    // Legacy behavior: Insert after system prompt (index 0)
    if (messages.length > 0 && messages[0].role === 'system') {
      return [messages[0], snapshotMessage, ...messages.slice(1)];
    }
    return [snapshotMessage, ...messages];
  } else {
    // Optimized for Caching: Append to the very end of the message list
    // This allows System + History to stay identical across turns
    return [...messages, snapshotMessage];
  }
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
