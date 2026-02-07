/**
 * TML Agent - Perception Loop Implementation
 *
 * This agent implements the TML (Terminal Markup Language) protocol with
 * the perception loop - the Agent receives a snapshot of exactly what
 * the user sees before each turn.
 *
 * Architecture:
 * 1. Perception: Parse injected [SNAPSHOT] block
 * 2. Analysis: Process user input + current state
 * 3. Design: Plan TML layout (respecting 30x20 constraints)
 * 4. Action: Emit RENDER_TML or EXEC_SYS actions
 */

import { OpenAI } from 'openai';
import type {
  ITMLState,
  TMLMessage,
  TMLAgentAction,
  IRenderTMLAction,
  IExecSysAction,
} from '../protocol/tml';
import { isTMLState, TML_PROMPT_MINIMAL } from '../protocol/tml';
import { StreamingTMLParser } from '../tml/parser';
import { TML_SYSTEM_PROMPT, createPerceptionSnapshot } from '../prompts/tml-system';
import type { ISession, IVirtualNode } from '../protocol/core';
import type { AgentConfig, AgentInput, AgentOutput, ToolCall } from './types';
import type {
  StreamEvent,
  StreamingInput,
  StreamingOptions,
  ThinkingEvent,
  LLMTokenEvent,
  UIUpdateEvent,
  FinalEvent,
  ErrorEvent,
} from './streaming/types';
import {
  injectSnapshot,
  createPerceptionBlock,
  convertTMLMessagesToLLMMessages,
  type LLMMessage,
} from './snapshot-inject';
import {
  createSession,
  incrementTurn,
} from './session/factory';
import {
  addMessageToHistory,
  createUserMessage,
  createAssistantMessage,
  updateSessionUI,
} from './session/mutations';

// ==========================================
// Configuration Defaults
// ==========================================

const DEFAULT_CONFIG: AgentConfig = {
  model: 'gpt-4o-mini',
  temperature: 0.7,
  maxTokens: 4096,
  verbose: false,
  maxHistoryMessages: 10,
};

// Terminal constraints from protocol
const TERMINAL_WIDTH = 30;
const TERMINAL_HEIGHT = 20;

// ==========================================
// TML Agent Types
// ==========================================

/**
 * Output from TML agent processing
 */
export interface TMLOutput {
  /** Actions to execute */
  actions: TMLAgentAction[];
  /** Updated session state */
  session: ISession;
  /** Whether processing succeeded */
  success: boolean;
  /** Error message if failed */
  error?: string;
  /** The rendered TML state */
  tmlState?: ITMLState;
}

/**
 * TML-specific streaming events
 */
export interface TMLStreamEvent {
  type: 'thinking' | 'llm_token' | 'tml_parse' | 'ui_update' | 'final' | 'error';
  timestamp: number;
  data?: unknown;
}

// ==========================================
// OpenAI Client Factory
// ==========================================

function createOpenAIClient(config: AgentConfig): OpenAI {
  const apiKey = config.apiKey ?? process.env.OPENAI_API_KEY ?? process.env.NVIDIA_API_KEY;
  const baseURL = process.env.OPENAI_BASE_URL ?? 'https://integrate.api.nvidia.com/v1';

  if (!apiKey) {
    throw new Error(
      'API key is required. Set OPENAI_API_KEY or NVIDIA_API_KEY environment variable, or pass it in the config.'
    );
  }

  return new OpenAI({
    apiKey,
    baseURL,
  });
}

// ==========================================
// TML Response Extraction
// ==========================================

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
  const tmlMatch = response.match(/<(Box|Stack|Text|List|Input|Ref)[\s\S]*?<\/\1>/);
  if (tmlMatch) {
    return tmlMatch[0];
  }

  // Try to extract self-closing tags
  const selfClosingMatch = response.match(/<(Box|Stack|Text|List|Input|Ref)[^>]*\/>/);
  if (selfClosingMatch) {
    return selfClosingMatch[0];
  }

  // Default: wrap plain text in a Box
  const escaped = response
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .trim();

  if (!escaped) {
    return '<Box border="single"><Text>No response</Text></Box>';
  }

  return `<Box border="single">${escaped}</Box>`;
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

// ==========================================
// Visual Heat Calculation
// ==========================================

/**
 * Calculates visual heat from TML content.
 *
 * @param content - TML markup string
 * @returns Visual heat metrics
 */
export function calculateVisualHeat(content: string): {
  tokenCost: number;
  densityCost: number;
  totalCost: number;
  pixelDensity: number;
  isHighDensity: boolean;
} {
  // Token estimate: ~4 chars per token
  const tokenCount = Math.ceil(content.length / 4);
  const tokenCost = tokenCount * 0.1;

  // Calculate pixel density from rendered content
  // Remove TML tags to get approximate text content
  const textContent = content.replace(/<[^>]+>/g, '');
  const nonSpaceChars = textContent.replace(/\s/g, '').length;
  const totalCells = TERMINAL_WIDTH * TERMINAL_HEIGHT;
  const pixelDensity = Math.min(1, nonSpaceChars / totalCells);
  const densityCost = pixelDensity * 0.05 * 100;

  const totalCost = tokenCost + densityCost;
  const isHighDensity = pixelDensity > 0.8;

  return {
    tokenCost,
    densityCost,
    totalCost,
    pixelDensity,
    isHighDensity,
  };
}

// ==========================================
// TML Agent Class
// ==========================================

export class TMLAgent {
  private config: AgentConfig;
  private client: OpenAI;
  private parser: StreamingTMLParser;

  constructor(config: Partial<AgentConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.client = createOpenAIClient(this.config);
    this.parser = new StreamingTMLParser();
  }

  /**
   * Process user input through the TML perception loop.
   *
   * @param input - Agent input with message and session
   * @returns TML output with actions and updated session
   */
  async process(input: AgentInput): Promise<TMLOutput> {
    // Input validation
    if (!input?.message?.trim()) {
      return this.createErrorOutput(input?.session ?? createTMLSession(), 'Message is required');
    }
    if (!input?.session?.id) {
      return this.createErrorOutput(createTMLSession(), 'Valid session is required');
    }

    const { message, session, context } = input;

    try {
      // 1. Add user message to history
      let updatedSession = addMessageToHistory(session, createUserMessage(message));

      // 2. Get current snapshot for perception loop
      const snapshot = this.getSessionSnapshot(updatedSession);

      // 3. Build messages with snapshot injection
      const messages = this.buildMessages(updatedSession, message, snapshot, context);

      // 4. Call LLM
      const response = await this.callLLM(messages);

      // 5. Extract TML from response
      const tmlContent = extractTMLFromResponse(response);
      const execSysAction = extractExecSysFromResponse(response);

      // 6. Render TML to get snapshot and ANSI
      const tmlState = this.renderTML(tmlContent);

      // 7. Build actions
      const actions: TMLAgentAction[] = [
        { type: 'RENDER_TML', payload: { tml: tmlContent } },
      ];
      if (execSysAction) {
        actions.push(execSysAction);
      }

      // 8. Update session with TML state
      updatedSession = this.updateSessionWithTML(updatedSession, tmlState);

      // 9. Add assistant message to history
      updatedSession = addMessageToHistory(
        updatedSession,
        createAssistantMessage(response)
      );

      // 10. Increment turn
      updatedSession = incrementTurn(updatedSession);

      return {
        actions,
        session: updatedSession,
        success: true,
        tmlState,
      };
    } catch (error) {
      console.error('TML Agent processing error:', error);
      return this.createErrorOutput(
        session,
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  /**
   * Process user input with streaming support.
   * Yields events as they occur during processing.
   *
   * @param input - Streaming input
   * @param options - Streaming options
   * @returns AsyncGenerator of stream events
   */
  async *processStream(
    input: StreamingInput,
    options: StreamingOptions = {}
  ): AsyncGenerator<StreamEvent> {
    const {
      emitTokens = true,
      emitThinking = true,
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
          thought: 'Processing with TML perception loop...',
          step: 1,
          totalSteps: 1,
        };
        yield thinkingEvent;
      }

      // Check for cancellation
      if (signal?.aborted) {
        throw new Error('Processing cancelled');
      }

      // 3. Get snapshot and build messages
      const snapshot = this.getSessionSnapshot(updatedSession);
      const messages = this.buildMessages(updatedSession, message, snapshot, context);

      // 4. Call LLM with streaming
      const stream = await this.client.chat.completions.create({
        model: this.config.model,
        messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
        temperature: this.config.temperature,
        max_tokens: options.maxTokens ?? this.config.maxTokens,
        stream: true,
      });

      // 5. Reset parser for new stream
      this.parser.reset();

      // 6. Process the stream
      for await (const chunk of stream) {
        if (signal?.aborted) {
          throw new Error('Processing cancelled');
        }

        const delta = chunk.choices[0]?.delta;
        if (!delta) continue;

        if (delta.content) {
          accumulatedContent += delta.content;

          // Feed to TML parser for real-time rendering
          this.parser.feed(delta.content);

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
      }

      // 7. Flush parser to complete any pending tags
      this.parser.flush();

      // 8. Extract TML and render final state
      const tmlContent = extractTMLFromResponse(accumulatedContent);
      const tmlState = this.renderTML(tmlContent);

      // 9. Update session
      updatedSession = this.updateSessionWithTML(updatedSession, tmlState);
      updatedSession = addMessageToHistory(
        updatedSession,
        createAssistantMessage(accumulatedContent)
      );
      updatedSession = incrementTurn(updatedSession);

      // 10. Emit UI update
      if (emitUIUpdates) {
        // Convert TML state to legacy IUIState for compatibility
        const uiState = this.convertTMLToUIState(tmlState);
        const uiUpdateEvent: UIUpdateEvent = {
          type: 'ui_update',
          timestamp: Date.now(),
          uiState,
          rootNode: { type: 'box', props: { content: tmlContent } },
        };
        yield uiUpdateEvent;
      }

      // 11. Emit final event
      const finalEvent: FinalEvent = {
        type: 'final',
        timestamp: Date.now(),
        session: updatedSession,
        success: true,
        finalContent: accumulatedContent,
      };
      yield finalEvent;

    } catch (error) {
      console.error('TML Agent streaming error:', error);

      const errorMessage = error instanceof Error ? error.message : String(error);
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

  /**
   * Build the message list for the LLM with snapshot injection.
   */
  private buildMessages(
    session: ISession,
    currentInput: string,
    snapshot: string | undefined,
    context?: Record<string, any>
  ): LLMMessage[] {
    const messages: LLMMessage[] = [];

    // Add system message with TML instructions
    const systemPrompt = this.buildSystemPrompt(context);
    messages.push({ role: 'system', content: systemPrompt });

    // Add conversation history (limited to recent messages)
    const recentHistory = session.history.slice(-(this.config.maxHistoryMessages ?? 10));
    for (const msg of recentHistory) {
      switch (msg.role) {
        case 'user':
          messages.push({ role: 'user', content: msg.content as string });
          break;
        case 'assistant':
          messages.push({
            role: 'assistant',
            content: msg.content as string,
          });
          break;
      }
    }

    // Add current input if not already in history
    const lastMessage = recentHistory[recentHistory.length - 1];
    if (!lastMessage || lastMessage.role !== 'user' || lastMessage.content !== currentInput) {
      messages.push({ role: 'user', content: currentInput });
    }

    // Inject snapshot for perception loop
    return injectSnapshot(messages, snapshot);
  }

  /**
   * Build the system prompt with TML context.
   */
  private buildSystemPrompt(context?: Record<string, any>): string {
    let prompt = TML_SYSTEM_PROMPT;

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
   * Call the LLM with the prepared messages.
   */
  private async callLLM(messages: LLMMessage[]): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      temperature: this.config.temperature,
      max_tokens: this.config.maxTokens,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('LLM returned empty response');
    }

    return content;
  }

  /**
   * Get the current snapshot from session.
   * Handles both TML and legacy session formats.
   */
  private getSessionSnapshot(session: ISession): string | undefined {
    // Check if session has TML state
    const tmlState = (session as unknown as Record<string, unknown>).tml;
    if (isTMLState(tmlState)) {
      return tmlState.snapshot;
    }

    // Check for legacy lastSnapshot field
    const lastSnapshot = (session as unknown as Record<string, unknown>).lastSnapshot;
    if (typeof lastSnapshot === 'string') {
      return lastSnapshot;
    }

    // No snapshot available
    return undefined;
  }

  /**
   * Render TML content to get state.
   */
  private renderTML(content: string): ITMLState {
    const parser = new StreamingTMLParser();
    parser.feed(content);
    parser.flush();

    const snapshot = parser.getSnapshot();
    const ansi = parser.getFrame();
    const heat = calculateVisualHeat(content);

    return {
      type: 'tml',
      content,
      snapshot,
      ansi,
      metadata: {
        pixelDensity: heat.pixelDensity,
        visualHeat: heat.totalCost,
        lastUpdated: Date.now(),
      },
    };
  }

  /**
   * Update session with new TML state.
   */
  private updateSessionWithTML(session: ISession, tmlState: ITMLState): ISession {
    return {
      ...session,
      tml: tmlState,
      lastSnapshot: tmlState.snapshot,
      ui: this.convertTMLToUIState(tmlState),
    } as ISession;
  }

  /**
   * Convert TML state to legacy IUIState for compatibility.
   */
  private convertTMLToUIState(tmlState: ITMLState): ISession['ui'] {
    // Create a virtual node representing the TML content
    const rootNode: IVirtualNode = {
      type: 'box',
      id: 'tml-root',
      props: {
        borderStyle: 'single',
        flexDirection: 'column',
      },
      children: [
        {
          type: 'text',
          id: 'tml-content',
          props: {
            content: tmlState.content,
          },
        },
      ],
    };

    return {
      root: rootNode,
      focusedId: 'tml-root',
      theme: 'dark',
      lastUpdated: Date.now(),
    };
  }

  /**
   * Create an error output.
   */
  private createErrorOutput(session: ISession, error: string): TMLOutput {
    const errorTML = `<Box border="single" color="red">
  <Text color="red" bold="true">Error</Text>
  <Text>${error}</Text>
</Box>`;

    const tmlState = this.renderTML(errorTML);

    return {
      actions: [{ type: 'RENDER_TML', payload: { tml: errorTML } }],
      session: this.updateSessionWithTML(session, tmlState),
      success: false,
      error,
      tmlState,
    };
  }

  /**
   * Create a new TML-enabled session.
   */
  createSession(context?: Record<string, any>): ISession {
    const session = createSession({ context });

    // Initialize with empty TML state
    const emptyTML = '<Box border="single"><Text>Welcome to AIOS</Text></Box>';
    const tmlState = this.renderTML(emptyTML);

    return {
      ...session,
      tml: tmlState,
      lastSnapshot: tmlState.snapshot,
    } as ISession;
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
}

// ==========================================
// Factory Functions
// ==========================================

/**
 * Creates a default TML state for new sessions.
 */
function createDefaultTMLState(): ITMLState {
  const content = '<Box border="single"><Text>Welcome to AIOS</Text></Box>';
  const parser = new StreamingTMLParser();
  parser.feed(content);
  parser.flush();

  const heat = calculateVisualHeat(content);

  return {
    type: 'tml',
    content,
    snapshot: parser.getSnapshot(),
    ansi: parser.getFrame(),
    metadata: {
      pixelDensity: heat.pixelDensity,
      visualHeat: heat.totalCost,
      lastUpdated: Date.now(),
    },
  };
}

/**
 * Create a TML-enabled session.
 * This is a standalone function that doesn't require an API key.
 */
export function createTMLSession(context?: Record<string, any>): ISession {
  const session = createSession({ context });
  const tmlState = createDefaultTMLState();

  return {
    ...session,
    tml: tmlState,
    lastSnapshot: tmlState.snapshot,
    ui: {
      root: {
        type: 'box',
        id: 'tml-root',
        props: {
          borderStyle: 'single',
          flexDirection: 'column',
        },
        children: [
          {
            type: 'text',
            id: 'tml-content',
            props: {
              content: tmlState.content,
            },
          },
        ],
      },
      focusedId: 'tml-root',
      theme: 'dark',
      lastUpdated: Date.now(),
    },
  } as ISession;
}

/**
 * Create a TML agent instance.
 */
export function createTMLAgent(config?: Partial<AgentConfig>): TMLAgent {
  return new TMLAgent(config);
}

/**
 * Type guard to check if a session is TML-enabled.
 */
export function isTMLSession(session: ISession): boolean {
  return (
    'tml' in session &&
    isTMLState((session as unknown as Record<string, unknown>).tml)
  );
}

/**
 * Get TML state from session if available.
 */
export function getTMLStateFromSession(session: ISession): ITMLState | undefined {
  const tml = (session as unknown as Record<string, unknown>).tml;
  return isTMLState(tml) ? tml : undefined;
}
