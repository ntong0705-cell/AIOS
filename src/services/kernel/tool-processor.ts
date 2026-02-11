/**
 * Tool Call Processing
 *
 * Handles processing of OpenAI tool calls, executing tools,
 * and collecting results.
 */

import { OpenAI } from 'openai';
import type { ISession, IAgentAction } from '@/schemas/core';
import type { StreamEvent } from './streaming/types';
import { executeTool } from '@/services/tools/registry';
import { getErrorMessage } from './agent-errors';
import {
  addMessageToHistory,
  createToolMessage,
  updateSessionUI,
} from '@/services/session/mutations';

// ==========================================
// Tool Call Processing
// ==========================================

export interface ToolCallResult {
  actions: IAgentAction[];
  toolResults: Array<{ toolName: string; result: unknown; toolCallId: string }>;
}

export async function processToolCalls(
  toolCalls: OpenAI.Chat.ChatCompletionMessageToolCall[],
  session: ISession
): Promise<ToolCallResult> {
  const actions: IAgentAction[] = [];
  const toolResults: Array<{ toolName: string; result: unknown; toolCallId: string }> = [];

  for (const toolCall of toolCalls) {
    // Type guard for function tool calls
    if (toolCall.type !== 'function') continue;

    const { name: toolName, arguments: argsJson } = toolCall.function;

    // Safely parse JSON with error handling
    let params: Record<string, unknown>;
    try {
      params = JSON.parse(argsJson);
    } catch (e) {
      return {
        actions: [],
        toolResults: [{
          toolName,
          result: { success: false, error: `Invalid JSON in tool arguments: ${getErrorMessage(e)}` },
          toolCallId: toolCall.id,
        }],
      };
    }

    // Execute the tool
    const result = await executeTool(toolName, params, session);

    // Track tool result with ID for OpenAI compliance
    toolResults.push({ toolName, result, toolCallId: toolCall.id });

    // Collect actions from tool result
    if (result.actions) {
      actions.push(...result.actions);
    }
  }

  return { actions, toolResults };
}

export async function processStreamToolCalls(
  toolCalls: OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall[],
  session: ISession,
  options: { emitToolCalls: boolean },
  onEvent: (event: StreamEvent) => void
): Promise<ToolCallResult> {
  const actions: IAgentAction[] = [];
  const toolResults: Array<{ toolName: string; result: unknown; toolCallId: string }> = [];

  for (const toolCall of toolCalls) {
    // Type guard for function tool calls
    if (!toolCall.function?.name) continue;

    const toolName = toolCall.function.name;
    const toolCallId = toolCall.id || `call_${Date.now()}`;

    // Safely parse JSON with error handling
    let params: Record<string, unknown>;
    try {
      params = JSON.parse(toolCall.function.arguments || '{}');
    } catch (e) {
      onEvent({
        type: 'error',
        timestamp: Date.now(),
        error: `Invalid JSON in tool arguments: ${getErrorMessage(e)}`,
      });
      return { actions: [], toolResults };
    }

    // Emit tool call event
    if (options.emitToolCalls) {
      onEvent({
        type: 'tool_call',
        timestamp: Date.now(),
        toolName,
        parameters: params,
        toolCallId,
      });
    }

    // Execute the tool
    const result = await executeTool(toolName, params, session);

    // Track tool result
    toolResults.push({ toolName, result, toolCallId });

    // Emit tool result event
    if (options.emitToolCalls) {
      onEvent({
        type: 'tool_result',
        timestamp: Date.now(),
        toolName,
        result,
        toolCallId,
      });
    }

    // Collect actions from tool result
    if (result.actions) {
      actions.push(...result.actions);
    }
  }

  return { actions, toolResults };
}

// ==========================================
// Session Update Utilities
// ==========================================

export function applyUIUpdates(
  session: ISession,
  actions: IAgentAction[]
): ISession {
  let updatedSession = session;

  for (const action of actions) {
    if (action.type === 'UPDATE_UI') {
      updatedSession = updateSessionUI(
        updatedSession,
        action.payload.root,
        action.payload.focusedId
      );
    }
  }

  return updatedSession;
}

export function addToolResultsToHistory(
  session: ISession,
  toolResults: Array<{ toolName: string; result: unknown; toolCallId?: string }>
): ISession {
  let updatedSession = session;

  for (const { toolName, result, toolCallId } of toolResults) {
    updatedSession = addMessageToHistory(
      updatedSession,
      createToolMessage(toolName, result, toolCallId)
    );
  }

  return updatedSession;
}
