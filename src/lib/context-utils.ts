import { TERMINAL } from '@/schemas/constants';

/**
 * Shared Context Utilities
 * 
 * This library provides pure functions for context manipulation that can be used
 * by both the Server (Kernel) and Client (React Hooks).
 * 
 * Goals:
 * 1. Ensure physical constraints (80x40) are enforced consistently.
 * 2. Ensure context dehydration (thought stripping) is identical in preview and inference.
 */

/**
 * Formats a snapshot to fit within the terminal physical constraints.
 * - Truncates to TERMINAL.HEIGHT lines max
 * - Truncates each line to TERMINAL.WIDTH chars max
 * - Pads lines to exactly TERMINAL.WIDTH characters for consistent formatting
 *
 * @param snapshot - Raw snapshot string
 * @returns Formatted snapshot string
 */
export function formatSnapshot(snapshot: string): string {
  if (!snapshot) return '';
  const lines = snapshot.split('\n').slice(0, TERMINAL.HEIGHT);
  return lines.map(l => l.slice(0, TERMINAL.WIDTH).padEnd(TERMINAL.WIDTH)).join('\n');
}

/**
 * Creates the standard perception block format.
 * Used by both backend injection and frontend preview.
 */
type PerceptionBlockOptions = {
  turn?: number;
  includeTimestamp?: boolean;
  extraBlocks?: string[];
};

export function createPerceptionBlock(
  snapshot: string,
  options: PerceptionBlockOptions = {}
): string {
  const formatted = formatSnapshot(snapshot);
  const headerParts: string[] = ['[SNAPSHOT]'];
  if (typeof options.turn === 'number') {
    headerParts.push(`turn=${options.turn}`);
  }
  if (options.includeTimestamp) {
    headerParts.push(`ts=${Date.now()}`);
  }
  const header = headerParts.join(' ');

  const extras = options.extraBlocks?.filter(Boolean) ?? [];
  const extraSection = extras.length > 0 ? `\n${extras.join('\n')}` : '';

  return `\n\n[PERCEPTION_LOOP_CONTEXT]\n${header}\n${formatted}\n[/SNAPSHOT]${extraSection}\n[/PERCEPTION_LOOP_CONTEXT]`;
}

/**
 * Dehydrates assistant content by stripping the "thought" field.
 * Returns a JSON string with only 'chat' and 'ui' fields.
 * 
 * @param content - Raw content (string or object)
 * @returns Dehydrated JSON string
 */
export function dehydrateAssistantContent(content: unknown): string {
  try {
    const parsed = typeof content === 'string' 
      ? (content.trim().startsWith('{') ? JSON.parse(content) : null) 
      : content;

    if (!parsed || typeof parsed !== 'object') {
      // If not valid JSON object, return as is (or handle as plain text)
      return typeof content === 'string' ? content : JSON.stringify(content);
    }

    // Protocol: Strip 'thought', keep 'chat', 'ui', and 'action'
    const result: any = {
      chat: (parsed as any).chat || '',
      ui: (parsed as any).ui || ''
    };

    if ((parsed as any).action) {
      result.action = (parsed as any).action;
    }

    return JSON.stringify(result);
  } catch (e) {
    // Fallback: return original
    return typeof content === 'string' ? content : JSON.stringify(content);
  }
}
