/**
 * AIOS Agent - ReAct Loop Implementation
 *
 * The main agent class that implements the ReAct (Reasoning + Acting) loop.
 * Uses LangChain core for LLM integration and tool calling.
 *
 * Architecture:
 * 1. Thinking Phase: Analyze input + history
 * 2. Action Phase: Call tools (UPDATE_UI, EXEC_SYS)
 * 3. Render Phase: VDOM state is rendered to ANSI
 */

import { OpenAI } from 'openai';
import { createLogger } from '@/lib/logger';
import type { ISession, IAgentAction, IVirtualNode, IUIState } from '@/schemas/core';

const logger = createLogger('agent');
import type {
  AgentConfig,
  AgentInput,
  AgentOutput,
  ReActState,
  ToolCall,
  Message,
} from '@/schemas/agent';
import type {
  StreamEvent,
  StreamingInput,
  StreamingOptions,
} from './streaming/types';
import {
  createSession,
} from '@/services/session/factory';
import {
  addMessageToHistory,
  createUserMessage,
  createAssistantMessage,
  createToolMessage,
  incrementTurn,
  updateSessionUI,
} from '@/services/session/mutations';
import {
  createErrorComponent,
} from '@/services/tools/vdom-helpers';

// Extracted modules
import { DEFAULT_CONFIG, createOpenAIClient, LLMClient, type OpenAIMessage } from './llm-client';
import { buildMessages } from './message-builder';
import {
  processToolCalls,
  processStreamToolCalls,
  applyUIUpdates,
  addToolResultsToHistory,
} from './tool-processor';
import {
  getErrorMessage,
  createErrorActions,
  createErrorOutput,
  createErrorEvent,
  validateInput,
} from './agent-errors';

// ==========================================
// Stream Processing
// ==========================================

interface StreamAccumulator {
  content: string;
  toolCalls: OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall[];
  hasToolCalls: boolean;
}

function createStreamAccumulator(): StreamAccumulator {
  return {
    content: '',
    toolCalls: [],
    hasToolCalls: false,
  };
}

function accumulateStreamChunk(
  acc: StreamAccumulator,
  chunk: OpenAI.Chat.ChatCompletionChunk
): { contentDelta?: string; toolCallDeltas?: OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall[] } {
  const delta = chunk.choices[0]?.delta;
  if (!delta) return {};

  const result: { contentDelta?: string; toolCallDeltas?: OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall[] } = {};

  // Handle content tokens
  if (delta.content) {
    acc.content += delta.content;
    result.contentDelta = delta.content;
  }

  // Handle tool calls
  if (delta.tool_calls && delta.tool_calls.length > 0) {
    acc.hasToolCalls = true;
    result.toolCallDeltas = delta.tool_calls;

    for (const toolCallDelta of delta.tool_calls) {
      if (toolCallDelta.index < 0) {
        console.warn('Invalid tool call index:', toolCallDelta.index);
        continue;
      }

      const existingCall = acc.toolCalls[toolCallDelta.index];
      if (existingCall) {
        if (toolCallDelta.function?.arguments) {
          existingCall.function!.arguments += toolCallDelta.function.arguments;
        }
      } else {
        acc.toolCalls[toolCallDelta.index] = toolCallDelta as OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall;
      }
    }
  }

  return result;
}

function buildAssistantMessage(
  content: string,
  toolCalls: OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall[]
): Message {
  const assistantToolCalls: ToolCall[] = toolCalls
    .filter(tc => tc.function?.name)
    .map(tc => ({
      name: tc.function!.name!,
      parameters: JSON.parse(tc.function!.arguments || '{}'),
    }));

  return createAssistantMessage(
    content,
    assistantToolCalls.length > 0 ? assistantToolCalls : undefined
  );
}

// ==========================================
// AIOS Agent Class
// ==========================================

export class AIOSAgent {
  private config: AgentConfig;
  private llmClient: LLMClient;

  constructor(config: Partial<AgentConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.llmClient = new LLMClient(createOpenAIClient(this.config), this.config);
  }

  /**
   * Process user input through the ReAct loop.
   */
  async process(input: AgentInput): Promise<AgentOutput> {
    const validationError = validateInput(input);
    if (validationError) {
      throw new Error(validationError);
    }

    const { message, session, context } = input;

    try {
      const updatedSession = await this.executeTurn(session, message, context);

      return {
        actions: this.extractActions(updatedSession),
        session: updatedSession,
        success: true,
      };
    } catch (error) {
      logger.error({ error, sessionId: session.id }, 'Agent processing error');
      return createErrorOutput(error, session);
    }
  }

  private async executeTurn(
    session: ISession,
    message: string,
    context?: Record<string, unknown>
  ): Promise<ISession> {
    // 1. Add user message to history
    let updatedSession = addMessageToHistory(session, createUserMessage(message));

    // 2. Build messages and call LLM
    const messages = buildMessages(updatedSession, message, this.config.maxHistoryMessages ?? 10, context);
    const response = await this.llmClient.call(messages);

    // 3. Process LLM response (tool calls)
    const { actions, assistantMessage, toolResults } = await this.processLLMResponse(response, updatedSession);

    // 4. Update session with assistant message
    updatedSession = addMessageToHistory(updatedSession, assistantMessage);

    // 5. Add tool results to session history
    updatedSession = addToolResultsToHistory(updatedSession, toolResults);

    // 6. Apply UI updates
    updatedSession = applyUIUpdates(updatedSession, actions);

    // 7. Increment turn counter
    return incrementTurn(updatedSession);
  }

  private async processLLMResponse(
    response: OpenAI.Chat.ChatCompletionMessage,
    session: ISession
  ): Promise<{
    actions: IAgentAction[];
    assistantMessage: Message;
    toolResults: Array<{ toolName: string; result: unknown; toolCallId: string }>;
  }> {
    const toolCalls = response.tool_calls ?? [];
    const { actions, toolResults } = await processToolCalls(toolCalls, session);

    const assistantMessage = createAssistantMessage(
      response.content || '',
      toolCalls.length > 0
        ? toolCalls
            .filter(tc => tc.type === 'function')
            .map(tc => ({
              name: tc.function.name,
              parameters: JSON.parse(tc.function.arguments),
            }))
        : undefined
    );

    return { actions, assistantMessage, toolResults };
  }

  private extractActions(session: ISession): IAgentAction[] {
    // Actions are stored in the session's last assistant message tool calls
    const lastMessage = session.history[session.history.length - 1];
    if (lastMessage?.role !== 'assistant') return [];

    // For now, return empty array - actions are applied during processing
    // This could be enhanced to track actions separately
    return [];
  }

  createSession(context?: Record<string, unknown>): ISession {
    return createSession({ context });
  }

  getConfig(): AgentConfig {
    return { ...this.config };
  }

  updateConfig(updates: Partial<AgentConfig>): void {
    this.config = { ...this.config, ...updates };
    this.llmClient = new LLMClient(createOpenAIClient(this.config), this.config);
  }

  // ==========================================
  // Streaming Support
  // ==========================================

  async *processStream(
    input: StreamingInput,
    options: StreamingOptions = {}
  ): AsyncGenerator<StreamEvent> {
    const validationError = validateInput(input);
    if (validationError) {
      yield { ...createErrorEvent(new Error(validationError)), session: input.session };
      return;
    }

    const {
      emitTokens = true,
      emitThinking = true,
      emitToolCalls = true,
      emitUIUpdates = true,
      signal,
    } = options;

    const { message, session, context } = input;
    let updatedSession = session;
    const acc = createStreamAccumulator();

    try {
      // 1. Add user message to history
      updatedSession = addMessageToHistory(updatedSession, createUserMessage(message));

      // 2. Emit thinking event
      if (emitThinking) {
        yield {
          type: 'thinking',
          timestamp: Date.now(),
          thought: 'Processing user input...',
          step: 1,
          totalSteps: 1,
        };
      }

      // Check for cancellation
      if (signal?.aborted) {
        throw new Error('Processing cancelled');
      }

      // 3. Build messages and stream LLM response
      const messages = buildMessages(updatedSession, message, this.config.maxHistoryMessages ?? 10, context);
      const stream = this.llmClient.stream(messages, options.maxTokens);

      // 4. Process the stream
      for await (const chunk of stream) {
        if (signal?.aborted) {
          throw new Error('Processing cancelled');
        }

        const { contentDelta } = accumulateStreamChunk(acc, chunk);

        if (contentDelta && emitTokens) {
          yield {
            type: 'llm_token',
            timestamp: Date.now(),
            token: contentDelta,
            accumulatedContent: acc.content,
          };
        }
      }

      // 5. Process tool calls if any
      const { actions, toolResults } = await processStreamToolCalls(
        acc.toolCalls,
        updatedSession,
        { emitToolCalls },
        () => { /* events are yielded by the function, handled differently */ }
      );

      // Re-emit tool events manually since processStreamToolCalls uses callback
      for (const toolResult of toolResults) {
        if (emitToolCalls) {
          yield {
            type: 'tool_call',
            timestamp: Date.now(),
            toolName: toolResult.toolName,
            parameters: {}, // Would need to track this separately
            toolCallId: toolResult.toolCallId,
          };
          yield {
            type: 'tool_result',
            timestamp: Date.now(),
            toolName: toolResult.toolName,
            result: toolResult.result,
            toolCallId: toolResult.toolCallId,
          };
        }
      }

      // 6. Create and add assistant message
      const assistantMessage = buildAssistantMessage(acc.content, acc.toolCalls);
      updatedSession = addMessageToHistory(updatedSession, assistantMessage);

      // 7. Add tool results to session history
      updatedSession = addToolResultsToHistory(updatedSession, toolResults);

      // 8. Apply UI updates and emit events
      for (const action of actions) {
        if (action.type !== 'UPDATE_UI') continue;

        updatedSession = updateSessionUI(
          updatedSession,
          action.payload.root,
          action.payload.focusedId
        );

        if (emitUIUpdates) {
          yield {
            type: 'ui_update',
            timestamp: Date.now(),
            uiState: updatedSession.ui,
            rootNode: action.payload.root,
          };
        }
      }

      // 9. Increment turn and emit final event
      updatedSession = incrementTurn(updatedSession);

      yield {
        type: 'final',
        timestamp: Date.now(),
        session: updatedSession,
        success: true,
        finalContent: acc.content,
      };

    } catch (error) {
      console.error('Agent streaming error:', error);
      yield* this.handleStreamError(error, updatedSession, emitUIUpdates);
    }
  }

  private *handleStreamError(
    error: unknown,
    session: ISession,
    emitUIUpdates: boolean
  ): Generator<StreamEvent> {
    const errorMessage = getErrorMessage(error);

    // Emit UI update with error component
    if (emitUIUpdates) {
      const errorComponent = createErrorComponent(errorMessage);
      const errorUIState: IUIState = {
        root: errorComponent as IVirtualNode,
        focusedId: 'error',
        theme: session.ui.theme,
        lastUpdated: Date.now(),
      };

      yield {
        type: 'ui_update',
        timestamp: Date.now(),
        uiState: errorUIState,
        rootNode: errorComponent as IVirtualNode,
      };
    }

    // Return error event
    yield {
      ...createErrorEvent(error),
      session,
    };
  }
}

// ==========================================
// ReAct Loop Implementation
// ==========================================

export class ReActAgent extends AIOSAgent {
  async runReActLoop(
    input: AgentInput,
    onStep?: (state: ReActState) => void
  ): Promise<AgentOutput> {
    const { message, session } = input;
    let currentSession = session;
    const actions: IAgentAction[] = [];
    const thoughts: string[] = [];

    const maxSteps = this.getConfig().maxReActSteps ?? 5;

    const state: ReActState = {
      step: 0,
      maxSteps,
      done: false,
      actions: [],
      thoughts: [],
    };

    while (state.step < state.maxSteps && !state.done) {
      state.step++;

      const prompt = this.buildReActPrompt(message, thoughts, actions);

      const result = await super.process({
        message: prompt,
        session: currentSession,
        context: input.context,
      });

      if (!result.success) {
        return result;
      }

      currentSession = result.session;
      actions.push(...result.actions);

      // Check if we're done (has UI updates means we're done)
      const hasUIUpdate = result.actions.some((a) => a.type === 'UPDATE_UI');
      if (hasUIUpdate) {
        state.done = true;
      }

      // Extract thought from response
      const lastMessage = currentSession.history[currentSession.history.length - 1];
      if (lastMessage?.role === 'assistant') {
        thoughts.push(lastMessage.content as string);
      }

      state.actions = actions;
      state.thoughts = thoughts;

      onStep?.({ ...state });
    }

    return {
      actions,
      session: currentSession,
      success: true,
    };
  }

  private buildReActPrompt(
    originalInput: string,
    previousThoughts: string[],
    previousActions: IAgentAction[]
  ): string {
    const parts: string[] = [originalInput];

    if (previousThoughts.length > 0) {
      parts.push(
        '\n\nPrevious reasoning:\n' +
        previousThoughts.map((thought, i) => `Step ${i + 1}: ${thought}`).join('\n')
      );
    }

    if (previousActions.length > 0) {
      parts.push(
        '\n\nActions taken so far:\n' +
        previousActions.map((action, i) => `${i + 1}. ${action.type}: ${JSON.stringify(action.payload)}`).join('\n')
      );
    }

    parts.push('\nContinue with the next step or finish if complete.');

    return parts.join('');
  }
}

// ==========================================
// Factory Functions
// ==========================================

export function createAgent(config?: Partial<AgentConfig>): AIOSAgent {
  return new AIOSAgent(config);
}

export function createReActAgent(config?: Partial<AgentConfig>): ReActAgent {
  return new ReActAgent(config);
}

export function createOpenAIAgent(
  apiKey: string,
  model: string = 'gpt-4o-mini',
  config?: Partial<AgentConfig>
): AIOSAgent {
  return new AIOSAgent({
    model,
    apiKey,
    ...config,
  });
}

export function createNVIDIAAgent(
  apiKey: string,
  model: string = 'nvidia/llama-3.1-nemotron-70b-instruct',
  config?: Partial<AgentConfig>
): AIOSAgent {
  return new AIOSAgent({
    model,
    apiKey,
    ...config,
  });
}

// ==========================================
// TML Agent Compatibility
// ==========================================

export {
  TMLAgent,
  createTMLAgent,
  createTMLSession,
  isTMLSession,
  getTMLStateFromSession,
  extractTMLFromResponse,
  extractExecSysFromResponse,
  calculateVisualHeat,
  type TMLOutput,
  type TMLStreamEvent,
} from './agent-tml';

export {
  injectSnapshot,
  createPerceptionBlock,
  extractSnapshotFromBlock,
  convertTMLMessagesToLLMMessages,
  attachSnapshotToMessage,
  type LLMMessage,
} from './snapshot-inject';
