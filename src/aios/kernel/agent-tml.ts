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
  IMetabolicImpact,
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
  extractTMLFromResponse,
  extractExecSysFromResponse,
  renderTML,
} from '../tml/pipeline';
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
import { getContextScanner } from './context-audit';
import { MetabolicExhaustionError } from './errors';
import { getDiagnostics } from './diagnostics';
import {
  calculateVisualHeat,
  calculatePixelDensity,
  TERMINAL,
} from '../protocol/constants';

// ==========================================
// Utility Functions
// ==========================================

/**
 * Escape special XML characters to prevent injection attacks
 */
function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Wrap a promise with a timeout.
 * Rejects with MetabolicExhaustionError if the timeout is exceeded.
 */
function withTimeout<T>(promise: Promise<T>, ms: number, context: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new MetabolicExhaustionError(context, ms)), ms)
    ),
  ]);
}

// ==========================================
// Configuration Defaults
// ==========================================

const DEFAULT_CONFIG: AgentConfig = {
  model: process.env.SILICONFLOW_MODEL || 'Pro/MiniMaxAI/MiniMax-M2.1',
  temperature: 0.7,
  maxTokens: 4096,
  verbose: false,
  maxHistoryMessages: 10,
};

// Terminal constraints from protocol
const TERMINAL_WIDTH = TERMINAL.WIDTH;
const TERMINAL_HEIGHT = TERMINAL.HEIGHT;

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
  const apiKey = config.apiKey
    ?? process.env.SILICONFLOW_API_KEY  // 优先使用 SiliconFlow
    ?? process.env.OPENAI_API_KEY
    ?? process.env.NVIDIA_API_KEY;

  const baseURL = process.env.SILICONFLOW_BASE_URL
    ?? process.env.OPENAI_BASE_URL
    ?? 'https://api.siliconflow.cn/v1';  // 默认改为 SiliconFlow

  if (!apiKey) {
    throw new Error('API key is required. Set SILICONFLOW_API_KEY or other supported environment variable.');
  }

  return new OpenAI({ apiKey, baseURL });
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

      // === CONTEXT AUDIT: START CYCLE ===
      const scanner = getContextScanner();
      const contextTokens = this.estimateMessageTokens(messages);
      scanner.startCycle(session.id, session.turnCount, contextTokens);
      // ===================================

      // 4. Call LLM (step-1: generate)
      const response = await this.callLLM(messages);

      // 5. Extract TML from response
      const tmlContent = extractTMLFromResponse(response);
      const execSysAction = extractExecSysFromResponse(response);

      // === CONTEXT AUDIT: RECORD OUTPUT ===
      scanner.recordOutputTokens(tmlContent);
      // =====================================

      // 6. Render TML to get snapshot and ANSI (step-2: render)
      const renderTraceId = `turn-${session.turnCount}-step-2-render`;
      const tmlState = this.renderTML(tmlContent, renderTraceId);

      // 7. Build actions
      const actions: TMLAgentAction[] = [
        { type: 'RENDER_TML', payload: { tml: tmlContent } },
      ];
      if (execSysAction) {
        actions.push(execSysAction);
      }

      // 8. Update session with TML state
      updatedSession = this.updateSessionWithTML(updatedSession, tmlState);

      // === CONTEXT AUDIT: COMPLETE CYCLE ===
      const auditMetrics = scanner.completeCycle();
      // Include audit in session context for debug mode
      if (session.mode && typeof session.mode === 'object' && 'debug' in session.mode && session.mode.debug) {
        updatedSession = {
          ...updatedSession,
          context: {
            ...updatedSession.context,
            lastContextAudit: auditMetrics,
          },
        };
      }
      // ======================================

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

    // Extract metabolic impact from session's TML state if available
    let metabolicImpact: IMetabolicImpact | undefined;
    const tmlState = (session as unknown as Record<string, unknown>).tml as ITMLState | undefined;
    if (tmlState?.metadata) {
      const { visualHeat, pixelDensity } = tmlState.metadata;
      const isHighDensity = pixelDensity > 0.8;
      const densityHeatPenalty = isHighDensity ? (pixelDensity - 0.8) * 50 : 0;
      // Estimate token count from content length (~4 chars per token)
      const tokenCount = Math.ceil(tmlState.content.length / 4);

      metabolicImpact = {
        visualHeat,
        energyCost: visualHeat, // visualHeat is already the total cost
        tokenCount,
        pixelDensity,
        isHighDensity,
        densityHeatPenalty,
      };
    }

    // Inject snapshot for perception loop
    return injectSnapshot(messages, snapshot, undefined, session, metabolicImpact);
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
   * Includes a 15-second timeout to prevent hanging.
   */
  private async callLLM(messages: LLMMessage[]): Promise<string> {
    const response = await withTimeout(
      this.client.chat.completions.create({
        model: this.config.model,
        messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
        temperature: this.config.temperature,
        max_tokens: this.config.maxTokens,
      }),
      45000,
      'LLM API call'
    );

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
  private renderTML(content: string, traceId?: string): ITMLState {
    // Use pipeline's renderTML with traceId support
    const result = renderTML(content, { traceId });

    // === REFLEX LOOP: Check for clipping diagnostics ===
    this.checkAndStoreClipWarning(traceId);
    // ==================================================

    return {
      type: 'tml',
      content,
      snapshot: result.snapshot,
      ansi: result.ansi,
      metadata: {
        pixelDensity: result.pixelDensity,
        visualHeat: result.visualHeat,
        lastUpdated: Date.now(),
        traceId,
      },
    };
  }

  /**
   * Reflex Loop: Check diagnostics for TML_CLIP events and store warning.
   * This makes clipping visible to the agent in the next turn.
   */
  private checkAndStoreClipWarning(traceId?: string): void {
    const diagnostics = getDiagnostics();
    const logSnapshot = diagnostics.getLogSnapshot(50); // Get recent events

    // Count TML_CLIP events
    const clipCount = logSnapshot.eventCounts.TML_CLIP ?? 0;

    if (clipCount > 0) {
      // Get recent clip events for detailed context
      const recentEvents = logSnapshot.events.filter(e => e.type === 'TML_CLIP');
      const latestClip = recentEvents[0]; // Most recent

      // Format warning message
      const warningMessage = `[WARNING] Physical Clipping Detected: ${clipCount} clip(s)`;

      // Log to diagnostics for system visibility
      // Note: Using 'value' field to store clipCount since metadata has strict typing
      diagnostics.logEvent(
        'TML_CLIP',
        warningMessage,
        'WARN',
        {
          traceId,
          x: latestClip?.metadata?.x,
          y: latestClip?.metadata?.y,
          value: clipCount, // Store clip count here for reflex loop tracking
          impact: `Content exceeded terminal bounds and was truncated. Total clips: ${clipCount}`,
          causality: traceId
            ? `RenderStep:${traceId} -> REFLEX_LOOP_CLIP_CHECK`
            : 'REFLEX_LOOP_CLIP_CHECK',
        }
      );

      // Note: The warning is now stored in the diagnostics log and will be
      // visible in the next turn via getLogSnapshot() in the perception loop.
      // No auto-retry is performed - the agent will see this in the next cycle.
    }
  }

  /**
   * Estimate token count from messages.
   */
  private estimateMessageTokens(messages: LLMMessage[]): number {
    const text = messages.map(m => m.content).join('');
    return Math.ceil(text.length / 4); // ~4 chars per token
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
    const safeError = escapeXml(error);
    const errorTML = `<Box border="single" color="red">
  <Text color="red" bold="true">Error</Text>
  <Text>${safeError}</Text>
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

  // Calculate metrics using protocol functions
  // Token estimate: ~4 chars per token
  const tokenCount = Math.ceil(content.length / 4);
  // Calculate pixel density from rendered content
  const textContent = content.replace(/<[^>]+>/g, '');
  const nonSpaceChars = textContent.replace(/\s/g, '').length;
  const pixelDensity = calculatePixelDensity(nonSpaceChars);
  const visualHeat = calculateVisualHeat(tokenCount, pixelDensity);

  return {
    type: 'tml',
    content,
    snapshot: parser.getSnapshot(),
    ansi: parser.getFrame(),
    metadata: {
      pixelDensity,
      visualHeat,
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
