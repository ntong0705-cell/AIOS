/**
 * AIOS Session Formatters
 *
 * History formatting functions for LLM prompts.
 */

import type { ISession } from '@/schemas/core';
import type { Message } from '@/schemas/agent';

// ==========================================
// History Formatting
// ==========================================

/**
 * Formats session history for inclusion in LLM prompts.
 */
export function formatHistoryForPrompt(
  session: ISession,
  maxMessages: number = 10
): string {
  const recentHistory = session.history.slice(-maxMessages);

  if (recentHistory.length === 0) {
    return 'No previous conversation.';
  }

  return recentHistory
    .map((msg) => {
      switch (msg.role) {
        case 'user':
          return `User: ${msg.content}`;
        case 'assistant':
          let text = `Assistant: ${msg.content}`;
          if (msg.toolCalls && msg.toolCalls.length > 0) {
            text +=
              '\n[Tool Calls: ' +
              msg.toolCalls.map((tc: { name: string; parameters: Record<string, any> }) => `${tc.name}(${JSON.stringify(tc.parameters)})`).join(', ') +
              ']';
          }
          return text;
        case 'tool':
          return `[Tool ${msg.toolName} result: ${JSON.stringify(msg.result)}]`;
        case 'system':
          return `[System: ${msg.content}]`;
        default:
          return `[Unknown message type]`;
      }
    })
    .join('\n\n');
}

/**
 * Converts session history to LangChain message format.
 */
export function historyToLangChainMessages(session: ISession): Array<{
  role: string;
  content: string;
}> {
  return session.history.map((msg) => {
    switch (msg.role) {
      case 'user':
        return { role: 'user', content: msg.content };
      case 'assistant':
        return { role: 'assistant', content: msg.content };
      case 'system':
        return { role: 'system', content: msg.content };
      case 'tool':
        return {
          role: 'tool',
          content: `Tool ${msg.toolName} result: ${JSON.stringify(msg.result)}`,
        };
      default:
        return { role: 'user', content: String(msg) };
    }
  });
}
