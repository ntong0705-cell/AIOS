/**
 * Message Builder
 *
 * Constructs the message array sent to the LLM, including system prompt,
 * conversation history, and current user input.
 */

import type { ISession } from '../protocol/core';
import { SYSTEM_PROMPT, getAllToolDescriptions } from './prompts';
import type { OpenAIMessage } from './llm-client';

// ==========================================
// Message Building
// ==========================================

export function buildSystemPrompt(context?: Record<string, unknown>): string {
  let prompt = SYSTEM_PROMPT;

  // Add tool descriptions
  prompt += '\n\n## Available Tools\n' + getAllToolDescriptions();

  // Add current context if provided
  if (context && Object.keys(context).length > 0) {
    prompt += '\n\n## Current Context\n' + JSON.stringify(context, null, 2);
  }

  // Add session info
  prompt += '\n\n## Session Info\n';
  const turnCount = typeof context?.turnCount === 'number' ? context.turnCount : 0;
  prompt += `- Turn: ${turnCount + 1}\n`;
  prompt += `- Theme: ${context?.theme ?? 'dark'}\n`;

  return prompt;
}

export function buildMessages(
  session: ISession,
  currentInput: string,
  maxHistoryMessages: number,
  context?: Record<string, unknown>
): OpenAIMessage[] {
  const messages: OpenAIMessage[] = [];

  // Add system message
  messages.push({ role: 'system', content: buildSystemPrompt(context) });

  // Add conversation history
  const recentHistory = session.history.slice(-maxHistoryMessages);
  for (const msg of recentHistory) {
    if (msg.role === 'user') {
      messages.push({ role: 'user', content: msg.content });
    } else if (msg.role === 'assistant') {
      messages.push({
        role: 'assistant',
        content: msg.content as string,
      });
    }
    // Tool messages are handled as part of assistant responses
  }

  // Add current input (if not already in history)
  const lastMessage = recentHistory[recentHistory.length - 1];
  if (!lastMessage || lastMessage.role !== 'user' || lastMessage.content !== currentInput) {
    messages.push({ role: 'user', content: currentInput });
  }

  return messages;
}
