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
import type { ISession, IAgentAction, IVirtualNode, IUIState } from '../protocol/core';
import type {
  AgentConfig,
  AgentInput,
  AgentOutput,
  ReActState,
  ToolCall,
  Message,
} from './types';
import type {
  StreamEvent,
  StreamingInput,
  StreamingOptions,
  ThinkingEvent,
  LLMTokenEvent,
  ToolCallEvent,
  ToolResultEvent,
  UIUpdateEvent,
  FinalEvent,
  ErrorEvent,
} from './streaming/types';
import { SYSTEM_PROMPT, getAllToolDescriptions } from './prompts';
import {
  createSession,
} from './session/factory';
import {
  addMessageToHistory,
  createUserMessage,
  createAssistantMessage,
  createToolMessage,
  incrementTurn,
  updateSessionUI,
} from './session/mutations';
import {
  TOOL_REGISTRY,
  executeTool,
} from './tools/registry';
import {
  createErrorComponent,
} from './tools/vdom-helpers';

// ==========================================
// Agent Configuration Defaults
// ==========================================

const DEFAULT_CONFIG: AgentConfig = {
  model: process.env.SILICONFLOW_MODEL || 'Pro/MiniMaxAI/MiniMax-M2.1',
  temperature: 0.7,
  maxTokens: 4096,
  verbose: false,
  maxHistoryMessages: 10,
  maxReActSteps: 5,
};

// ==========================================
// OpenAI Client Factory
// ==========================================

/**
 * Creates an OpenAI client configured for the agent.
 * Prioritizes SiliconFlow API, then OpenAI, then NVIDIA.
 */
function createOpenAIClient(config: AgentConfig): OpenAI {
  const apiKey = config.apiKey
    ?? process.env.SILICONFLOW_API_KEY
    ?? process.env.OPENAI_API_KEY
    ?? process.env.NVIDIA_API_KEY;

  const baseURL = process.env.SILICONFLOW_BASE_URL
    ?? process.env.OPENAI_BASE_URL
    ?? 'https://api.siliconflow.cn/v1';

  if (!apiKey) {
    throw new Error(
      'API key is required. Set SILICONFLOW_API_KEY, OPENAI_API_KEY, or NVIDIA_API_KEY environment variable, or pass it in the config.'
    );
  }

  return new OpenAI({
    apiKey,
    baseURL,
  });
}

// ==========================================
// Tool Definitions for OpenAI
// ==========================================

const UPDATE_UI_TOOL: OpenAI.Chat.ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'UPDATE_UI',
    description: `Update the terminal UI with a new VDOM tree.

This is the primary tool for displaying content to the user. You can create:
- Boxes with borders (single, double, round, classic)
- Text with colors and formatting
- Nested layouts with flexDirection (row/column)
- Titled panels and containers

Examples:
1. Simple message: { type: "box", props: { borderStyle: "single" }, children: [{ type: "text", props: { content: "Hello" } }] }
2. Two-column layout: { type: "box", props: { flexDirection: "row" }, children: [...] }
3. Colored text: { type: "text", props: { content: "Error!", color: "red", bold: true } }`,
    parameters: {
      type: 'object',
      properties: {
        root: {
          type: 'object',
          description: 'Root UI component with type, props, and optional children',
          properties: {
            type: {
              type: 'string',
              enum: ['box', 'text'],
              description: 'Component type',
            },
            id: {
              type: 'string',
              description: 'Optional semantic identifier',
            },
            props: {
              type: 'object',
              description: 'Component-specific properties',
            },
            children: {
              type: 'array',
              description: 'Child components (for boxes)',
              items: {
                type: 'object',
              },
            },
          },
          required: ['type', 'props'],
        },
        focusedId: {
          type: 'string',
          description: 'Optional ID of element to focus',
        },
      },
      required: ['root'],
    },
  },
};

const SYS_OP_TOOL: OpenAI.Chat.ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'EXEC_SYS',
    description: `Execute a system operation command.

Available commands:
- clear: Clear the terminal screen
- echo [message]: Print a message to the system log
- navigate [path]: Navigate to a different view/path
- set_context [key] [value]: Set a context variable

Use these for system-level operations that don't directly affect the UI.

Note: Command execution is disabled for security. Use UPDATE_UI for displaying output.`,
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'Command name (clear, echo, navigate, set_context)',
        },
        args: {
          type: 'array',
          items: { type: 'string' },
          description: 'Command arguments',
        },
      },
      required: ['command'],
    },
  },
};

const TOOLS: OpenAI.Chat.ChatCompletionTool[] = [UPDATE_UI_TOOL, SYS_OP_TOOL];

// ==========================================
// Message Types for OpenAI
// ==========================================

type OpenAIMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: OpenAI.Chat.ChatCompletionMessageToolCall[] }
  | { role: 'tool'; content: string; tool_call_id: string };

// ==========================================
// AIOS Agent Class
// ==========================================

export class AIOSAgent {
  private config: AgentConfig;
  private client: OpenAI;

  constructor(config: Partial<AgentConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.client = createOpenAIClient(this.config);
  }

  /**
   * Process user input through the ReAct loop.
   *
   * @param input - The agent input containing message and session
   * @returns Agent output with actions and updated session
   */
  async process(input: AgentInput): Promise<AgentOutput> {
    // Input validation
    if (!input?.message?.trim()) {
      throw new Error('Message is required');
    }
    if (!input?.session?.id) {
      throw new Error('Valid session is required');
    }

    const { message, session, context } = input;

    try {
      // 1. Add user message to history
      let updatedSession = addMessageToHistory(session, createUserMessage(message));

      // 2. Thinking Phase: Build messages for LLM
      const messages = this.buildMessages(updatedSession, message, context);

      // 3. Action Phase: Call LLM with tools
      const response = await this.callLLM(messages);

      // 4. Process LLM response (tool calls)
      const { actions, assistantMessage, toolResults } = await this.processLLMResponse(
        response,
        updatedSession
      );

      // 5. Update session with assistant message and actions
      updatedSession = addMessageToHistory(updatedSession, assistantMessage);

      // 5b. Add tool results to session history
      for (const toolResult of toolResults) {
        updatedSession = addMessageToHistory(
          updatedSession,
          createToolMessage(toolResult.toolName, toolResult.result)
        );
      }

      // 6. Apply any UI updates to session state
      for (const action of actions) {
        if (action.type === 'UPDATE_UI') {
          updatedSession = updateSessionUI(
            updatedSession,
            action.payload.root,
            action.payload.focusedId
          );
        }
      }

      // 7. Increment turn counter
      updatedSession = incrementTurn(updatedSession);

      return {
        actions,
        session: updatedSession,
        success: true,
      };
    } catch (error) {
      console.error('Agent processing error:', error);

      // Return error state with fallback UI
      const errorActions: IAgentAction[] = [
        {
          type: 'UPDATE_UI',
          payload: {
            root: createErrorComponent(
              `Error: ${error instanceof Error ? error.message : String(error)}`
            ) as IVirtualNode,
          },
        },
      ];

      return {
        actions: errorActions,
        session,
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Build the message list for the LLM.
   */
  private buildMessages(
    session: ISession,
    currentInput: string,
    context?: Record<string, any>
  ): OpenAIMessage[] {
    const messages: OpenAIMessage[] = [];

    // Add system message
    const systemPrompt = this.buildSystemPrompt(context);
    messages.push({ role: 'system', content: systemPrompt });

    // Add conversation history
    const recentHistory = session.history.slice(-(this.config.maxHistoryMessages ?? 10)); // Last N messages
    for (const msg of recentHistory) {
      switch (msg.role) {
        case 'user':
          messages.push({ role: 'user', content: msg.content });
          break;
        case 'assistant':
          messages.push({
            role: 'assistant',
            content: msg.content as string,
          });
          break;
        // Tool messages are handled as part of assistant responses
      }
    }

    // Add current input (if not already in history)
    const lastMessage = recentHistory[recentHistory.length - 1];
    if (!lastMessage || lastMessage.role !== 'user' || lastMessage.content !== currentInput) {
      messages.push({ role: 'user', content: currentInput });
    }

    return messages;
  }

  /**
   * Build the system prompt with context.
   */
  private buildSystemPrompt(context?: Record<string, any>): string {
    let prompt = SYSTEM_PROMPT;

    // Add tool descriptions
    prompt += '\n\n## Available Tools\n' + getAllToolDescriptions();

    // Add current context if provided
    if (context && Object.keys(context).length > 0) {
      prompt += '\n\n## Current Context\n' + JSON.stringify(context, null, 2);
    }

    // Add session info
    prompt += '\n\n## Session Info\n';
    prompt += `- Turn: ${(context?.turnCount ?? 0) + 1}\n`;
    prompt += `- Theme: ${context?.theme ?? 'dark'}\n`;

    return prompt;
  }

  /**
   * Call the LLM with tools.
   */
  private async callLLM(messages: OpenAIMessage[]): Promise<OpenAI.Chat.ChatCompletionMessage> {
    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      tools: TOOLS,
      tool_choice: 'auto',
      temperature: this.config.temperature,
      max_tokens: this.config.maxTokens,
    });

    const message = response.choices[0]?.message;
    if (!message) {
      throw new Error('LLM returned empty response');
    }

    return message;
  }

  /**
   * Process the LLM response and extract tool calls.
   */
  private async processLLMResponse(
    response: OpenAI.Chat.ChatCompletionMessage,
    session: ISession
  ): Promise<{
    actions: IAgentAction[];
    assistantMessage: Message;
    toolResults: Array<{ toolName: string; result: any; toolCallId: string }>;
  }> {
    const actions: IAgentAction[] = [];
    const toolCalls: ToolCall[] = [];
    const toolResults: Array<{ toolName: string; result: any; toolCallId: string }> = [];

    // Check for tool calls
    if (response.tool_calls && response.tool_calls.length > 0) {
      for (const toolCall of response.tool_calls) {
        // Type guard for function tool calls
        if (!('function' in toolCall)) continue;
        const toolName = (toolCall as { function: { name: string } }).function.name;

        // Safely parse JSON with error handling
        let params: Record<string, any>;
        try {
          params = JSON.parse((toolCall as { function: { arguments: string } }).function.arguments);
        } catch (e) {
          return {
            actions: [],
            assistantMessage: createAssistantMessage(`Error: Invalid JSON in tool arguments: ${e instanceof Error ? e.message : String(e)}`),
            toolResults: [],
          };
        }

        toolCalls.push({
          name: toolName,
          parameters: params,
        });

        // Execute the tool
        const result = await executeTool(toolName, params, session);

        // Track tool result with ID for OpenAI compliance
        toolResults.push({
          toolName,
          result,
          toolCallId: toolCall.id,
        });

        // Collect actions from tool result
        if (result.actions) {
          actions.push(...result.actions);
        }
      }
    }

    // Create assistant message
    const assistantMessage = createAssistantMessage(
      response.content || '',
      toolCalls.length > 0 ? toolCalls : undefined
    );

    return { actions, assistantMessage, toolResults };
  }

  /**
   * Create a new session for this agent.
   */
  createSession(context?: Record<string, any>): ISession {
    return createSession({ context });
  }

  /**
   * Get the agent configuration.
   */
  getConfig(): AgentConfig {
    return { ...this.config };
  }

  /**
   * Update the agent configuration.
   */
  updateConfig(updates: Partial<AgentConfig>): void {
    this.config = { ...this.config, ...updates };
    this.client = createOpenAIClient(this.config);
  }

  // ==========================================
  // Streaming Support
  // ==========================================

  /**
   * Process user input through the ReAct loop with streaming support.
   *
   * This method yields stream events in real-time as they occur:
   * - 'thinking': When processing starts
   * - 'llm_token': Individual tokens from the LLM (if emitTokens is enabled)
   * - 'tool_call': When a tool is invoked
   * - 'tool_result': When a tool execution completes
   * - 'ui_update': When the UI state is updated
   * - 'final': When processing completes successfully
   * - 'error': If an error occurs
   *
   * @param input - The streaming input containing message and session
   * @param options - Streaming options for controlling event emission
   * @returns AsyncGenerator yielding StreamEvent objects
   *
   * @example
   * ```typescript
   * const stream = agent.processStream({ message: 'Hello', session });
   * for await (const event of stream) {
   *   console.log(event.type, event);
   * }
   * ```
   */
  async *processStream(
    input: StreamingInput,
    options: StreamingOptions = {}
  ): AsyncGenerator<StreamEvent> {
    const {
      emitTokens = true,
      emitThinking = true,
      emitToolCalls = true,
      emitUIUpdates = true,
      signal,
    } = options;

    // Input validation
    if (!input?.message?.trim()) {
      const errorEvent: ErrorEvent = {
        type: 'error',
        timestamp: Date.now(),
        error: 'Message is required',
      };
      yield errorEvent;
      return;
    }
    if (!input?.session?.id) {
      const errorEvent: ErrorEvent = {
        type: 'error',
        timestamp: Date.now(),
        error: 'Valid session is required',
      };
      yield errorEvent;
      return;
    }

    const { message, session, context } = input;
    let updatedSession = session;
    let accumulatedContent = '';

    try {
      // 1. Add user message to history
      updatedSession = addMessageToHistory(updatedSession, createUserMessage(message));

      // 2. Emit thinking event
      if (emitThinking) {
        const thinkingEvent: ThinkingEvent = {
          type: 'thinking',
          timestamp: Date.now(),
          thought: 'Processing user input...',
          step: 1,
          totalSteps: 1,
        };
        yield thinkingEvent;
      }

      // Check for cancellation
      if (signal?.aborted) {
        throw new Error('Processing cancelled');
      }

      // 3. Build messages for LLM
      const messages = this.buildMessages(updatedSession, message, context);

      // 4. Call LLM with streaming
      const stream = await this.client.chat.completions.create({
        model: this.config.model,
        messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
        tools: TOOLS,
        tool_choice: 'auto',
        temperature: this.config.temperature,
        max_tokens: options.maxTokens ?? this.config.maxTokens,
        stream: true,
      });

      let toolCalls: OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall[] = [];
      let hasToolCalls = false;

      // 5. Process the stream
      for await (const chunk of stream) {
        // Check for cancellation
        if (signal?.aborted) {
          throw new Error('Processing cancelled');
        }

        const delta = chunk.choices[0]?.delta;
        if (!delta) continue;

        // Handle content tokens
        if (delta.content) {
          accumulatedContent += delta.content;
          if (emitTokens) {
            const tokenEvent: LLMTokenEvent = {
              type: 'llm_token',
              timestamp: Date.now(),
              token: delta.content,
              accumulatedContent,
            };
            yield tokenEvent;
          }
        }

        // Handle tool calls
        if (delta.tool_calls && delta.tool_calls.length > 0) {
          hasToolCalls = true;
          for (const toolCallDelta of delta.tool_calls) {
            // Validate index
            if (toolCallDelta.index < 0) {
              console.warn('Invalid tool call index:', toolCallDelta.index);
              continue;
            }

            // Accumulate tool call data
            const existingCall = toolCalls[toolCallDelta.index];
            if (existingCall) {
              if (toolCallDelta.function?.arguments) {
                existingCall.function!.arguments += toolCallDelta.function.arguments;
              }
            } else {
              toolCalls[toolCallDelta.index] = toolCallDelta as OpenAI.Chat.ChatCompletionChunk.Choice.Delta.ToolCall;
            }
          }
        }
      }

      // 6. Process tool calls if any
      const actions: IAgentAction[] = [];
      const toolResults: Array<{ toolName: string; result: any; toolCallId: string }> = [];

      if (hasToolCalls && toolCalls.length > 0) {
        for (const toolCall of toolCalls) {
          // Type guard for function tool calls
          if (!('function' in toolCall) || !toolCall.function) continue;

          const toolName = toolCall.function.name;
          if (!toolName) continue; // Skip if no tool name

          const toolCallId = toolCall.id || `call_${Date.now()}`;

          // Safely parse JSON with error handling
          let params: Record<string, any>;
          try {
            params = JSON.parse(toolCall.function.arguments || '{}');
          } catch (e) {
            const errorEvent: ErrorEvent = {
              type: 'error',
              timestamp: Date.now(),
              error: `Invalid JSON in tool arguments: ${e instanceof Error ? e.message : String(e)}`,
            };
            yield errorEvent;
            return;
          }

          // Emit tool call event
          if (emitToolCalls) {
            const toolCallEvent: ToolCallEvent = {
              type: 'tool_call',
              timestamp: Date.now(),
              toolName,
              parameters: params,
              toolCallId,
            };
            yield toolCallEvent;
          }

          // Execute the tool
          const result = await executeTool(toolName, params, updatedSession);

          // Track tool result
          toolResults.push({
            toolName,
            result,
            toolCallId,
          });

          // Emit tool result event
          if (emitToolCalls) {
            const toolResultEvent: ToolResultEvent = {
              type: 'tool_result',
              timestamp: Date.now(),
              toolName,
              result,
              toolCallId,
            };
            yield toolResultEvent;
          }

          // Collect actions from tool result
          if (result.actions) {
            actions.push(...result.actions);
          }
        }
      }

      // 7. Create assistant message
      const assistantToolCalls: ToolCall[] = toolCalls
        .filter(tc => 'function' in tc && tc.function && tc.function.name)
        .map(tc => ({
          name: tc.function!.name!,
          parameters: JSON.parse(tc.function!.arguments || '{}'),
        }));

      const assistantMessage = createAssistantMessage(
        accumulatedContent,
        assistantToolCalls.length > 0 ? assistantToolCalls : undefined
      );

      // 8. Update session with assistant message
      updatedSession = addMessageToHistory(updatedSession, assistantMessage);

      // 9. Add tool results to session history
      for (const toolResult of toolResults) {
        updatedSession = addMessageToHistory(
          updatedSession,
          createToolMessage(toolResult.toolName, toolResult.result)
        );
      }

      // 10. Apply any UI updates to session state
      for (const action of actions) {
        if (action.type === 'UPDATE_UI') {
          updatedSession = updateSessionUI(
            updatedSession,
            action.payload.root,
            action.payload.focusedId
          );

          // Emit UI update event
          if (emitUIUpdates) {
            const uiUpdateEvent: UIUpdateEvent = {
              type: 'ui_update',
              timestamp: Date.now(),
              uiState: updatedSession.ui,
              rootNode: action.payload.root,
            };
            yield uiUpdateEvent;
          }
        }
      }

      // 11. Increment turn counter
      updatedSession = incrementTurn(updatedSession);

      // 12. Emit final event
      const finalEvent: FinalEvent = {
        type: 'final',
        timestamp: Date.now(),
        session: updatedSession,
        success: true,
        finalContent: accumulatedContent,
      };
      yield finalEvent;

    } catch (error) {
      console.error('Agent streaming error:', error);

      const errorMessage = error instanceof Error ? error.message : String(error);

      // Emit UI update with error component for consistency with process()
      if (emitUIUpdates) {
        const errorComponent = createErrorComponent(errorMessage);
        const errorUIState: IUIState = {
          root: errorComponent as IVirtualNode,
          focusedId: 'error',
          theme: updatedSession.ui.theme,
          lastUpdated: Date.now(),
        };

        const uiUpdateEvent: UIUpdateEvent = {
          type: 'ui_update',
          timestamp: Date.now(),
          uiState: errorUIState,
          rootNode: errorComponent as IVirtualNode,
        };
        yield uiUpdateEvent;
      }

      // Return error event
      const errorEvent: ErrorEvent = {
        type: 'error',
        timestamp: Date.now(),
        error: errorMessage,
        originalError: error instanceof Error ? error : undefined,
        session: updatedSession,
      };
      yield errorEvent;
    }
  }
}

// ==========================================
// ReAct Loop Implementation
// ==========================================

/**
 * Implements the full ReAct loop with multiple steps.
 *
 * This is an alternative to the single-turn process() method,
 * allowing for multi-step reasoning before producing final actions.
 */
export class ReActAgent extends AIOSAgent {

  /**
   * Execute a multi-step ReAct loop.
   */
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

      // Build prompt with previous thoughts
      const prompt = this.buildReActPrompt(message, thoughts, actions);

      // Process single turn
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
      if (lastMessage && lastMessage.role === 'assistant') {
        thoughts.push(lastMessage.content as string);
      }

      state.actions = actions;
      state.thoughts = thoughts;

      if (onStep) {
        onStep({ ...state });
      }
    }

    return {
      actions,
      session: currentSession,
      success: true,
    };
  }

  /**
   * Build a ReAct-style prompt that includes previous reasoning.
   */
  private buildReActPrompt(
    originalInput: string,
    previousThoughts: string[],
    previousActions: IAgentAction[]
  ): string {
    let prompt = originalInput;

    if (previousThoughts.length > 0) {
      prompt += '\n\nPrevious reasoning:\n';
      previousThoughts.forEach((thought, i) => {
        prompt += `Step ${i + 1}: ${thought}\n`;
      });
    }

    if (previousActions.length > 0) {
      prompt += '\nActions taken so far:\n';
      previousActions.forEach((action, i) => {
        prompt += `${i + 1}. ${action.type}: ${JSON.stringify(action.payload)}\n`;
      });
    }

    prompt += '\nContinue with the next step or finish if complete.';

    return prompt;
  }
}

// ==========================================
// Factory Functions
// ==========================================

/**
 * Create a standard AIOS agent.
 */
export function createAgent(config?: Partial<AgentConfig>): AIOSAgent {
  return new AIOSAgent(config);
}

/**
 * Create a ReAct agent with multi-step reasoning.
 */
export function createReActAgent(config?: Partial<AgentConfig>): ReActAgent {
  return new ReActAgent(config);
}

/**
 * Create an agent with OpenAI configuration.
 */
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

// ==========================================
// TML Agent Compatibility
// ==========================================

/**
 * Re-export TML agent types and functions for convenience.
 * This allows existing code to import TML support from the main agent module.
 */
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

/**
 * Create an agent with NVIDIA API configuration.
 */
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
