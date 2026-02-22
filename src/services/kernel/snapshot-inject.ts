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
import { createPerceptionBlock, formatSnapshot, dehydrateAssistantContent } from '@/lib/context-utils';

// Re-export context utilities for convenience
export { createPerceptionBlock, formatSnapshot, dehydrateAssistantContent } from '@/lib/context-utils';
import type { RefRegistry } from '@/services/tml/ref-registry';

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
  name?: string;
}

// ==========================================
// Snapshot Injection
// ==========================================

/**
 * Injects a terminal snapshot into the message list for the perception loop.
 *
 * Strategy: "Perception-at-End" (KV Cache Friendly)
 *
 * @param messages - Original message array
 * @param snapshot - The 80x40 ASCII snapshot to inject
 * @returns Modified message array with snapshot injected
 */
export function injectSnapshot(
  messages: LLMMessage[],
  snapshot: string | undefined,
  registry?: RefRegistry,
  session?: ISession,
  metabolicImpact?: IMetabolicImpact,
  position: 'start' | 'end' = 'end'
): LLMMessage[] {
  if (!snapshot) return messages;

  const extraBlocks: string[] = [];
  const context = (session?.context && typeof session.context === 'object')
    ? (session.context as Record<string, unknown>)
    : undefined;
  const diagnosticsMode = context?.perceptionDiagnosticsMode;
  const isDebugMode = Boolean(
    session?.mode
    && typeof session.mode === 'object'
    && 'debug' in session.mode
    && session.mode.debug === true
  );
  const includeDiagnostics = diagnosticsMode === 'always' || isDebugMode;

  // Add ACTIVE_REFS block only in diagnostics mode
  if (includeDiagnostics && registry) {
    const refs = registry.getAll();
    if (refs.length > 0) {
      let block = '[ACTIVE_REFS]\n';
      for (const ref of refs) {
        block += `${ref.id}: (${ref.x},${ref.y},${ref.width},${ref.height})\n`;
      }
      block += '[/ACTIVE_REFS]';
      extraBlocks.push(block);
    }
  }

  const logSnapshot = getDiagnostics().getLogSnapshot(5);

  // SYSTEM_CONSOLE - diagnostics mode only
  if (includeDiagnostics) {
    const clipEvents = logSnapshot.events.filter(e => e.type === 'TML_CLIP');
    if (clipEvents.length > 0) {
      let block = '[SYSTEM_CONSOLE]\n';
      for (const event of clipEvents) {
        const meta = event.metadata;
        if (meta && meta.component && meta.dimension) {
          block += `CLIP: ${meta.component} ${meta.dimension} ${meta.requested}/${meta.available} at (${meta.x ?? 0},${meta.y ?? 0})\n`;
        } else {
          const pos = event.metadata ? ` at (${event.metadata.x ?? 0},${event.metadata.y ?? 0})` : '';
          block += `CLIP: ${event.message}${pos}\n`;
        }
      }
      block += '[/SYSTEM_CONSOLE]';
      extraBlocks.push(block);
    }
  }

  // Add debug blocks if debug mode is enabled
  if (isDebugMode) {
    const nonClipEvents = logSnapshot.events.filter(e => e.type !== 'TML_CLIP');
    if (nonClipEvents.length > 0) {
      let block = '[DEBUG_CONSOLE]\n';
      for (const event of nonClipEvents) {
        block += `${event.severity}: ${event.message}\n`;
      }
      block += '[/DEBUG_CONSOLE]';
      extraBlocks.push(block);
    }

    const scanner = getContextScanner();
    const metrics = scanner.getCurrentMetrics();
    if (metrics) {
      extraBlocks.push(`[CONTEXT_AUDIT] Pressure: ${(metrics.windowPressure * 100).toFixed(0)}% | Density: ${metrics.reasoningDensity.toFixed(1)}\n[/CONTEXT_AUDIT]`);
    }

    if (metabolicImpact) {
      let block = '[METABOLISM]\n';
      block += `visualHeat: ${metabolicImpact.visualHeat.toFixed(2)} | energyCost: ${metabolicImpact.energyCost.toFixed(2)}\n`;
      block += '[/METABOLISM]';
      extraBlocks.push(block);
    }
  }

  const snapshotContent = createPerceptionBlock(snapshot, {
    extraBlocks,
  });

  const snapshotMessage: LLMMessage = {
    role: 'system',
    content: snapshotContent,
  };

  if (position === 'start') {
    // Legacy behavior: Insert after system prompt (index 0)
    if (messages.length > 0 && (messages[0].role === 'system' || messages[0].role === 'developer')) {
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

/**
 * Dehydrates message history for KV Cache optimization.
 * 
 * Performs three key operations:
 * 1. Thought Offload: Parses assistant JSON messages and strips the "thought" field.
 * 2. UI Summarization: Replaces historical UI code with a brief semantic summary.
 * 3. Snapshot Offload: Ensures historical snapshots are not included.
 * 
 * @param messages - Raw message history
 * @returns Optimized message list ready for inference
 */
export function dehydrateMessages(messages: LLMMessage[]): LLMMessage[] {
  const optimized: LLMMessage[] = [];

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const isLatest = i === messages.length - 1;

    if (isPerceptionMessage(msg)) {
      continue;
    }

    if (msg.role === 'assistant') {
      try {
        const contentStr = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
        if (contentStr.trim().startsWith('{')) {
          const parsed = JSON.parse(contentStr);
          
          // Latest message keeps UI for continuity, historical ones get summarized
          const dehydrated = {
            chat: parsed.chat,
            ui: isLatest ? parsed.ui : summarizeUI(parsed.ui),
            action: parsed.action
          };

          optimized.push({
            role: 'assistant',
            content: JSON.stringify(dehydrated)
          });
        } else {
          optimized.push(msg);
        }
      } catch (e) {
        optimized.push(msg);
      }
    } else {
      optimized.push({
        role: msg.role,
        content: msg.content
      });
    }
  }

  return optimized;
}

/**
 * Summarizes TML UI code into a brief logic-only string.
 * Captures tag names and identity attributes (id/title) for context.
 */
function summarizeUI(ui: string | undefined): string {
  if (!ui) return '';
  
  // Advanced regex to capture tag and its key attributes (id or title)
  // Matches: <TagName id="xxx" title="yyy" ...
  const tagRegex = /<([a-zA-Z0-9]+)(?:\s+[^>]*?(id|title)=["']([^"']+)["'])?[^>]*?>/g;
  const summaries: string[] = [];
  const matches = ui.matchAll(tagRegex);

  for (const match of matches) {
    const [, tagName, attrName, attrValue] = match;
    if (attrName && attrValue) {
      // Format: Tag#id or Tag(title)
      const connector = attrName === 'id' ? '#' : ':';
      summaries.push(`${tagName}${connector}${attrValue}`);
    } else {
      summaries.push(tagName);
    }
  }

  if (summaries.length === 0) return '[Empty UI]';
  
  // Use a Set to keep only unique component identities to save space
  const uniqueSummaries = Array.from(new Set(summaries));
  return `[UI: ${uniqueSummaries.join(', ')} shown]`;
}

function isPerceptionMessage(msg: LLMMessage): boolean {
  if (msg.role !== 'system') return false;
  if (typeof msg.content === 'string') {
    return msg.content.includes('[PERCEPTION_LOOP_CONTEXT]');
  }
  if (Array.isArray(msg.content)) {
    const text = msg.content
      .map((part) => ('text' in part && typeof part.text === 'string' ? part.text : ''))
      .join('');
    return text.includes('[PERCEPTION_LOOP_CONTEXT]');
  }
  return false;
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
