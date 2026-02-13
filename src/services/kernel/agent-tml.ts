/**
 * TML Agent - Perception Loop Implementation
 *
 * This agent implements the TML (Terminal Markup Language) protocol with
 * the perception loop - the Agent receives a snapshot of exactly what
 * the user sees before each turn.
 */

import { OpenAI } from 'openai';
import { z } from 'zod';
import { zodResponseFormat } from 'openai/helpers/zod';
import type {
  ITMLState,
  TMLAgentAction,
  IMetabolicImpact,
} from '@/schemas/tml';

// Define the structured output schema using Zod
const SystemFrameSchema = z.object({
  thought: z.string().describe('Your internal reasoning process'),
  chat: z.string().describe('Response text shown to the user'),
  ui: z.string().describe('TML markup code for the terminal screen'),
  action: z.object({
    type: z.string(),
    params: z.record(z.string(), z.any()),
  }).optional().nullable(),
});

import { isTMLState } from '@/schemas/tml';
import { StreamingTMLParser } from '@/services/tml/parser';
import type { ISession, IVirtualNode } from '@/schemas/core';
import type { AgentConfig, AgentInput } from '@/schemas/agent';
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
  processStreamToolCalls,
  applyUIUpdates,
  addToolResultsToHistory,
} from './tool-processor';
import type { LLMContentPart, LLMMessage } from './snapshot-inject';
import { buildLLMMessages } from '@/services/kernel/message-build';
import {
  extractTMLFromResponse,
  extractExecSysFromResponse,
  extractSystemFrameFromResponse,
  renderTML,
} from '@/services/tml/pipeline';

// Re-export functions for backward compatibility
export { extractTMLFromResponse, extractExecSysFromResponse } from '@/services/tml/pipeline';
export { calculateVisualHeat } from '@/schemas/constants';
import {
  createSession,
  incrementTurn,
} from '@/services/session/factory';
import {
  addMessageToHistory,
  createUserMessage,
  createAssistantMessage,
} from '@/services/session/mutations';
import { getContextScanner } from './context-audit';
import { MetabolicExhaustionError } from './errors';
import { getDiagnostics } from './diagnostics';
import { calculatePixelDensity } from '@/schemas/constants';
import { applyBaseMetabolicRate, isEnergyDepleted, forceInterruptMode } from '@/services/session/metabolism';
import { dehydrateAssistantContent, formatSnapshot } from '@/lib/context-utils';
import { dehydrateMessages } from './snapshot-inject';
import { UIArchitectAgent, createUIArchitectAgent, type AtomicTMLOutput } from './ui-architect';

// ==========================================
// Types
// ==========================================

interface UsageWithDetails extends OpenAI.CompletionUsage {
  prompt_tokens_details?: {
    cached_tokens?: number;
  };
}

/** Output from TML agent processing */
export interface TMLOutput {
  actions: TMLAgentAction[];
  session: ISession;
  success: boolean;
  error?: string;
  tmlState?: ITMLState;
  architectResult?: AtomicTMLOutput;
}

/** TML-specific streaming events */
export interface TMLStreamEvent {
  type: 'thinking' | 'llm_token' | 'tml_parse' | 'ui_update' | 'final' | 'error';
  timestamp: number;
  data?: unknown;
}

/** Session with TML state extension */
interface SessionWithTML extends ISession {
  tml?: ITMLState;
  lastSnapshot?: string;
}

/** Input validation result */
interface ValidationResult {
  valid: boolean;
  session: ISession;
  error?: string;
}

/** Processing context for a single turn */
interface TurnContext {
  message: string;
  contentParts?: Array<{ type: string; [key: string]: unknown }>;
  session: ISession;
  context?: Record<string, unknown>;
  isInteraction?: boolean;
}

// ==========================================
// Configuration
// ==========================================

const DEFAULT_CONFIG: AgentConfig = {
  model: process.env.AIOS_MODEL || process.env.SILICONFLOW_MODEL || 'Pro/MiniMaxAI/MiniMax-M2.1',
  temperature: 0.7,
  maxTokens: 4096,
  structuredOutputs: 'auto',
  jsonModeFallback: true,
  instructionRole: 'system',
  verbose: false,
  maxHistoryMessages: 10,
};

const LLM_TIMEOUT_MS = 45000;

// ==========================================
// Utility Functions
// ==========================================

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function supportsStructuredOutputs(model: string): boolean {
  const normalized = model.toLowerCase();
  if (normalized.startsWith('gpt-4o-mini')) {
    return true;
  }

  const match = normalized.match(/^gpt-4o-(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return false;

  const [, year, month, day] = match;
  const modelDate = new Date(Number(year), Number(month) - 1, Number(day));
  const minDate = new Date(2024, 7, 6);
  return modelDate >= minDate;
}

function shouldUseStructuredOutputs(config: AgentConfig): boolean {
  const mode = config.structuredOutputs ?? 'auto';
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return supportsStructuredOutputs(config.model);
}

function buildResponseFormat(config: AgentConfig) {
  if (shouldUseStructuredOutputs(config)) {
    return zodResponseFormat(SystemFrameSchema, 'system_frame');
  }

  if (config.jsonModeFallback !== false) {
    return { type: 'json_object' } as const;
  }

  return undefined;
}

const JSON_MODE_INSTRUCTION = [
  'Output a single JSON object only.',
  'Use this schema: {"thought":"","chat":"","ui":"","action":{}}.',
  'Do not include any extra text outside the JSON.',
].join(' ');

function buildMaxTokenParams(
  config: AgentConfig,
  maxTokensOverride?: number,
  maxCompletionTokensOverride?: number
): { max_tokens?: number; max_completion_tokens?: number } {
  const maxCompletionTokens = maxCompletionTokensOverride ?? config.maxCompletionTokens;
  if (typeof maxCompletionTokens === 'number') {
    return { max_completion_tokens: maxCompletionTokens };
  }

  const maxTokens = maxTokensOverride ?? config.maxTokens;
  if (typeof maxTokens === 'number') {
    return { max_tokens: maxTokens };
  }

  return {};
}

function withTimeout<T>(promise: Promise<T>, ms: number, context: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new MetabolicExhaustionError(context, ms)), ms)
    ),
  ]);
}

function createOpenAIClient(config: AgentConfig): OpenAI {
  const apiKey = config.apiKey
    ?? process.env.SILICONFLOW_API_KEY
    ?? process.env.OPENAI_API_KEY
    ?? process.env.NVIDIA_API_KEY;

  const baseURL = process.env.SILICONFLOW_BASE_URL
    ?? process.env.OPENAI_BASE_URL
    ?? 'https://api.siliconflow.cn/v1';

  if (!apiKey) {
    throw new Error('API key is required. Set SILICONFLOW_API_KEY or other supported environment variable.');
  }

  return new OpenAI({ apiKey, baseURL });
}

// ==========================================
// Session Type Helpers
// ==========================================

function getTMLState(session: SessionWithTML): ITMLState | undefined {
  return session.tml;
}

function getSessionSnapshot(session: SessionWithTML): string | undefined {
  const tmlState = getTMLState(session);
  if (isTMLState(tmlState)) {
    return tmlState.snapshot;
  }

  if (typeof session.lastSnapshot === 'string') {
    return session.lastSnapshot;
  }

  return undefined;
}

function isDebugMode(session: ISession): boolean {
  return session.mode?.type === 'BOOT' && session.mode.debug === true;
}

// ==========================================
// Message Building
// ==========================================

function extractMetabolicImpact(session: SessionWithTML): IMetabolicImpact | undefined {
  const tmlState = getTMLState(session);
  if (!tmlState?.metadata) {
    return undefined;
  }

  const { visualHeat, pixelDensity } = tmlState.metadata;
  const isHighDensity = pixelDensity > 0.8;
  const densityHeatPenalty = isHighDensity ? (pixelDensity - 0.8) * 50 : 0;
  const tokenCount = Math.ceil(tmlState.content.length / 4);

  return {
    visualHeat,
    energyCost: visualHeat,
    tokenCount,
    pixelDensity,
    isHighDensity,
    densityHeatPenalty,
  };
}


// ==========================================
// TML Rendering
// ==========================================

function createTMLState(content: string, traceId?: string): ITMLState {
  const result = renderTML(content, { traceId });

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

function checkAndStoreClipWarning(traceId?: string): void {
  const diagnostics = getDiagnostics();
  const logSnapshot = diagnostics.getLogSnapshot(50);
  const clipCount = logSnapshot.eventCounts.TML_CLIP ?? 0;

  if (clipCount === 0) {
    return;
  }

  const recentEvents = logSnapshot.events.filter(e => e.type === 'TML_CLIP');
  const latestClip = recentEvents[0];
  const warningMessage = `[WARNING] Physical Clipping Detected: ${clipCount} clip(s)`;

  diagnostics.logEvent(
    'TML_CLIP',
    warningMessage,
    'WARN',
    {
      traceId,
      x: latestClip?.metadata?.x,
      y: latestClip?.metadata?.y,
      value: clipCount,
      impact: `Content exceeded terminal bounds and was truncated. Total clips: ${clipCount}`,
      causality: traceId
        ? `RenderStep:${traceId} -> REFLEX_LOOP_CLIP_CHECK`
        : 'REFLEX_LOOP_CLIP_CHECK',
    }
  );
}

function renderTMLWithDiagnostics(content: string, traceId?: string): ITMLState {
  const tmlState = createTMLState(content, traceId);
  checkAndStoreClipWarning(traceId);
  return tmlState;
}

// ==========================================
// UI State Conversion
// ==========================================

function convertTMLToUIState(tmlState: ITMLState): ISession['ui'] {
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

function updateSessionWithTML(session: ISession, tmlState: ITMLState): SessionWithTML {
  return {
    ...session,
    tml: tmlState,
    lastSnapshot: tmlState.snapshot,
    ui: convertTMLToUIState(tmlState),
  };
}

// ==========================================
// Error Handling
// ==========================================

function createErrorTML(error: string): string {
  const safeError = escapeXml(error);
  return `<Box border="single" color="red">
  <Text color="red" bold="true">Error</Text>
  <Text>${safeError}</Text>
</Box>`;
}

function createErrorOutput(session: ISession, error: string): TMLOutput {
  const errorTML = createErrorTML(error);
  const tmlState = renderTMLWithDiagnostics(errorTML);

  return {
    actions: [{ type: 'RENDER_TML', payload: { tml: errorTML } }],
    session: updateSessionWithTML(session, tmlState) as ISession,
    success: false,
    error,
    tmlState,
  };
}

function createErrorEvent(error: string): ErrorEvent {
  return {
    type: 'error',
    timestamp: Date.now(),
    error,
  };
}

// ==========================================
// Token Estimation
// ==========================================

function estimateMessageTokens(messages: LLMMessage[]): number {
  const getTextPart = (part: LLMContentPart): string => {
    if ('text' in part && typeof part.text === 'string') {
      return part.text;
    }
    return '';
  };

  const text = messages.map((m) => {
    if (typeof m.content === 'string') return m.content;
    return m.content
      .map((part) => getTextPart(part))
      .join('');
  }).join('');
  return Math.ceil(text.length / 4);
}

export function normalizeSystemFrameResponse(raw: string): { json: string; frame: { thought: string; chat: string; ui: string; action: Record<string, unknown> } } {
  const parsed = extractSystemFrameFromResponse(raw);
  const thought = parsed?.thought ?? '';
  const chat = parsed?.chat ?? raw;
  const ui = parsed?.ui ?? extractTMLFromResponse(parsed?.chat ?? raw);
  const action = (parsed?.action && typeof parsed.action === 'object') ? (parsed.action as Record<string, unknown>) : {};
  const frame = { thought, chat, ui, action };
  return { json: JSON.stringify(frame), frame };
}

// ==========================================
// LLM Client
// ==========================================

class LLMClient {
  private client: OpenAI;
  private config: AgentConfig;

  constructor(config: AgentConfig) {
    this.config = config;
    this.client = createOpenAIClient(config);
  }

  async complete(messages: LLMMessage[]): Promise<string> {
    const responseFormat = buildResponseFormat(this.config);
    const response = await withTimeout(
      this.client.chat.completions.create({
        model: this.config.model,
        messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
        temperature: this.config.temperature,
        ...buildMaxTokenParams(this.config),
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }),
      LLM_TIMEOUT_MS,
      'LLM API call'
    );

    this.logUsage(response.usage as UsageWithDetails | undefined);

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('LLM returned empty response');
    }

    return content;
  }

  async *stream(
    messages: LLMMessage[],
    options: StreamingOptions
  ): AsyncGenerator<{ content?: string; delta?: string }> {
    const stream = await this.client.chat.completions.create({
      model: this.config.model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      temperature: this.config.temperature,
      ...buildMaxTokenParams(this.config, options.maxTokens, options.maxCompletionTokens),
      stream: true,
    });

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        yield { delta, content: delta };
      }
    }
  }

  getRawClient(): OpenAI {
    return this.client;
  }

  updateConfig(config: AgentConfig): void {
    this.config = config;
    this.client = createOpenAIClient(config);
  }

  private logUsage(usage: UsageWithDetails | undefined): void {
    if (!usage) return;
    // Usage metrics can be recorded to diagnostics or telemetry here
  }
}

// ==========================================
// Context Audit
// ==========================================

class ContextAuditor {
  private scanner = getContextScanner();

  start(sessionId: string, turnCount: number, contextTokens: number): void {
    this.scanner.startCycle(sessionId, turnCount, contextTokens);
  }

  recordOutput(output: string): void {
    this.scanner.recordOutputTokens(output);
  }

  complete(): { windowPressure: number; reasoningDensity: number } | null {
    return this.scanner.completeCycle();
  }

  getCurrentMetrics(): { windowPressure: number; reasoningDensity: number } | null {
    return this.scanner.getCurrentMetrics();
  }
}

// ==========================================
// Input Validation
// ==========================================

function validateInput(input: AgentInput | StreamingInput | undefined): ValidationResult {
  if (!input?.message?.trim()) {
    return {
      valid: false,
      session: createTMLSession(),
      error: 'Message is required',
    };
  }

  if (!input?.session?.id) {
    return {
      valid: false,
      session: createTMLSession(),
      error: 'Valid session is required',
    };
  }

  return {
    valid: true,
    session: input.session,
  };
}

// ==========================================
// TML Agent
// ==========================================

export class TMLAgent {
  private config: AgentConfig;
  private llmClient: LLMClient;
  private parser: StreamingTMLParser;
  private auditor: ContextAuditor;
  private uiArchitect: UIArchitectAgent;

  constructor(config: Partial<AgentConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.llmClient = new LLMClient(this.config);
    this.parser = new StreamingTMLParser();
    this.auditor = new ContextAuditor();
    this.uiArchitect = createUIArchitectAgent({
      apiKey: this.config.apiKey,
      model: this.config.model,
    });
  }

  /**
   * Process user input through the TML perception loop.
   */
  async process(input: AgentInput): Promise<TMLOutput> {
    const validation = validateInput(input);
    if (!validation.valid) {
      return createErrorOutput(validation.session, validation.error!);
    }

    const { message, contentParts, session, context, isInteraction } = input;

    try {
      return await this.executeTurn({ message, contentParts, session: session as SessionWithTML, context, isInteraction });
    } catch (error) {
      console.error('TML Agent processing error:', error);
      return createErrorOutput(
        session,
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  private async executeTurn(ctx: TurnContext): Promise<TMLOutput> {
    // 1. Get current snapshot for causal persistence
    const snapshot = getSessionSnapshot(ctx.session);

    // 2. Add user message to history
    const userContent = ctx.contentParts && ctx.contentParts.length > 0
      ? ctx.contentParts
      : ctx.message;
    const userMessage = createUserMessage(userContent);

    let session: SessionWithTML = addMessageToHistory(
      ctx.session,
      userMessage
    ) as SessionWithTML;

    // 3. Build messages with snapshot injection (now using 'end' position via buildMessages)
    const responseFormat = buildResponseFormat(this.config);
    const extraInstruction = responseFormat?.type === 'json_object'
      ? JSON_MODE_INSTRUCTION
      : undefined;
    const { messages } = buildLLMMessages({
      system: {
        context: ctx.context,
        extraInstruction,
        instructionRole: this.config.instructionRole ?? 'system',
      },
      history: session.history,
      current: {
        input: ctx.message,
        contentParts: ctx.contentParts,
      },
      perception: {
        snapshot,
        include: !ctx.isInteraction && session.turnCount > 0,
        session,
        metabolicImpact: extractMetabolicImpact(session),
      },
      maxHistoryMessages: this.config.maxHistoryMessages ?? 10,
    });

    // 3. Start context audit
    const contextTokens = estimateMessageTokens(messages);
    this.auditor.start(session.id, session.turnCount, contextTokens);

    // 4. Call LLM
    const response = await this.llmClient.complete(messages);
    const normalized = normalizeSystemFrameResponse(response);

    // 5. Refinement: Translate Semantic TML to Atomic TML via UI-Architect
    let atomicTML = normalized.frame.ui;
    let architectResult: AtomicTMLOutput | undefined = undefined;
    
    try {
      architectResult = await this.uiArchitect.translateFull(normalized.frame.ui);
      atomicTML = architectResult.atomicTML;
    } catch (error) {
      console.warn('UI-Architect translation failed, falling back to raw UI:', error);
    }

    // 6. Extract actions
    const execSysAction = extractExecSysFromResponse(response);

    // 7. Record output for audit
    this.auditor.recordOutput(atomicTML);

    // 8. Render Atomic TML
    const renderTraceId = `turn-${session.turnCount}-step-2-render`;
    const tmlState = renderTMLWithDiagnostics(atomicTML, renderTraceId);

    // 9. Build actions
    const actions: TMLAgentAction[] = [
      { type: 'RENDER_TML', payload: { tml: atomicTML } },
    ];
    if (execSysAction) {
      actions.push(execSysAction);
    }

    // 9. Update session
    session = updateSessionWithTML(session, tmlState);
    session = this.attachAuditMetrics(session);
    
    // Save the SEMANTIC content (Intent) to history to keep context clean for GODAgent
    session = addMessageToHistory(
      session,
      createAssistantMessage(
        dehydrateAssistantContent({
          thought: normalized.frame.thought, // Keep semantic thought
          chat: normalized.frame.chat,
          ui: normalized.frame.ui, // <--- This is the SEMANTIC TML (Intent)
          action: normalized.frame.action,
        })
      )
    );
    session = incrementTurn(session);

    // 10. Apply Base Metabolic Rate (BMR) - deduct energy per turn
    session = applyBaseMetabolicRate(session);

    // 11. Check if energy depleted after BMR deduction
    if (isEnergyDepleted(session)) {
      session = forceInterruptMode(session, 1, 'Energy depleted after metabolic deduction. System interrupted.');
    }

    return {
      actions,
      session: session as ISession,
      success: true,
      tmlState,
      architectResult,
    };
  }

  private attachAuditMetrics(session: SessionWithTML): SessionWithTML {
    if (!isDebugMode(session)) {
      return session;
    }

    const auditMetrics = this.auditor.complete();
    if (!auditMetrics) {
      return session;
    }

    return {
      ...session,
      context: {
        ...session.context,
        lastContextAudit: auditMetrics,
      },
    } as SessionWithTML;
  }

  /**
   * Process user input with streaming support.
   */
  async *processStream(
    input: StreamingInput,
    options: StreamingOptions = {}
  ): AsyncGenerator<StreamEvent> {
    const validation = validateInput(input);
    if (!validation.valid) {
      yield createErrorEvent(validation.error!);
      return;
    }

    const { message, session, context, isInteraction } = input;
    let updatedSession = session;

    try {
      yield* this.executeStreamTurn(
        { message, session: session as SessionWithTML, context, isInteraction },
        options,
        (session) => { updatedSession = session as ISession; }
      );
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

  private async *executeStreamTurn(
    ctx: TurnContext,
    options: StreamingOptions,
    updateSession: (session: SessionWithTML) => void
  ): AsyncGenerator<StreamEvent> {
    const {
      emitTokens = true,
      emitThinking = true,
      emitUIUpdates = true,
      emitToolCalls = false,
      signal,
    } = options;

    // 1. Add user message
    const snapshot = getSessionSnapshot(ctx.session);
    const userContent = ctx.contentParts && ctx.contentParts.length > 0
      ? ctx.contentParts
      : ctx.message;

    const userMessage = createUserMessage(userContent);

    let session: SessionWithTML = addMessageToHistory(
      ctx.session,
      userMessage
    ) as SessionWithTML;

    // 2. Emit thinking event
    if (emitThinking) {
      yield this.createThinkingEvent();
    }

    // 3. Check cancellation
    if (signal?.aborted) {
      throw new Error('Processing cancelled');
    }

    // 4. Build messages
    const responseFormat = buildResponseFormat(this.config);
    const extraInstruction = responseFormat?.type === 'json_object'
      ? JSON_MODE_INSTRUCTION
      : undefined;
    const { messages } = buildLLMMessages({
      system: {
        context: ctx.context,
        extraInstruction,
        instructionRole: this.config.instructionRole ?? 'system',
      },
      history: session.history,
      current: {
        input: ctx.message,
        contentParts: ctx.contentParts,
      },
      perception: {
        snapshot,
        include: !ctx.isInteraction && session.turnCount > 0,
        session,
        metabolicImpact: extractMetabolicImpact(session),
      },
      maxHistoryMessages: this.config.maxHistoryMessages ?? 10,
    });

    // 5. Reset parser and stream
    this.parser.reset();

    let accumulatedContent = '';
    const toolCallAccumulator = new Map<string, {
      id: string;
      index: number;
      type?: 'function';
      function: { name?: string; arguments?: string };
    }>();

    // Use OpenAI Structured Outputs
    const stream = await this.llmClient.getRawClient().chat.completions.create({
      model: this.config.model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      temperature: this.config.temperature,
      ...buildMaxTokenParams(this.config, options.maxTokens, options.maxCompletionTokens),
      stream: true,
      ...(responseFormat ? { response_format: responseFormat } : {}),
      stream_options: { include_usage: true },
    });

    let finalUsage: FinalEvent['usage'] | undefined;

    for await (const chunk of stream) {
      if (signal?.aborted) {
        throw new Error('Processing cancelled');
      }

      if (chunk.usage) {
        finalUsage = {
          prompt_tokens: chunk.usage.prompt_tokens,
          completion_tokens: chunk.usage.completion_tokens,
          total_tokens: chunk.usage.total_tokens,
          ...(chunk.usage.prompt_tokens_details
            ? {
                prompt_tokens_details: {
                  cached_tokens: chunk.usage.prompt_tokens_details.cached_tokens,
                },
              }
            : {}),
        };
      }

      const delta = chunk.choices[0]?.delta;
      if (!delta) continue;

      if (delta.content) {
        accumulatedContent += delta.content;
        // Directly yield the raw JSON tokens
        if (emitTokens) {
          yield this.createTokenEvent(delta.content, accumulatedContent, false);
        }
      }

      if (delta.tool_calls) {
        for (const call of delta.tool_calls) {
          const id = call.id ?? `call_${call.index ?? toolCallAccumulator.size}`;
          const existing = toolCallAccumulator.get(id) ?? {
            id,
            index: call.index ?? toolCallAccumulator.size,
            type: call.type,
            function: {},
          };
          if (call.type) existing.type = call.type;
          if (call.function?.name) existing.function.name = call.function.name;
          if (call.function?.arguments) {
            existing.function.arguments = `${existing.function.arguments ?? ''}${call.function.arguments}`;
          }
          toolCallAccumulator.set(id, existing);
        }
      }
    }

    // 6. Execute tool calls if present
    const assembledToolCalls = Array.from(toolCallAccumulator.values())
      .sort((a, b) => a.index - b.index)
      .filter(call => Boolean(call.function.name))
      .map(call => ({
        index: call.index,
        id: call.id,
        type: call.type ?? 'function',
        function: {
          name: call.function.name as string,
          arguments: call.function.arguments ?? '{}',
        },
      }));

    if (assembledToolCalls.length > 0) {
      const pendingEvents: StreamEvent[] = [];
      const { actions, toolResults } = await processStreamToolCalls(
        assembledToolCalls,
        session as ISession,
        { emitToolCalls },
        (event) => pendingEvents.push(event)
      );

      for (const event of pendingEvents) {
        yield event;
      }

      session = applyUIUpdates(session, actions) as SessionWithTML;
      session = addToolResultsToHistory(session, toolResults) as SessionWithTML;
    }

    // 7. Finalize session with parsed JSON
    const normalizedFinal = normalizeSystemFrameResponse(accumulatedContent);
    
    // Refinement: Translate Semantic TML to Atomic TML
    let atomicTML = normalizedFinal.frame.ui;
    let architectResult: AtomicTMLOutput | undefined = undefined;
    try {
      architectResult = await this.uiArchitect.translateFull(normalizedFinal.frame.ui);
      atomicTML = architectResult.atomicTML;
    } catch (error) {
      console.warn('UI-Architect translation failed in stream, falling back:', error);
    }

    const tmlState = renderTMLWithDiagnostics(atomicTML);

    // 7. Update session
    session = updateSessionWithTML(session, tmlState);
    
    // Save the SEMANTIC content (Intent) to history
    session = addMessageToHistory(
      session,
      createAssistantMessage(
        dehydrateAssistantContent({
          thought: normalizedFinal.frame.thought,
          chat: normalizedFinal.frame.chat,
          ui: normalizedFinal.frame.ui,
          action: normalizedFinal.frame.action,
        })
      )
    ) as SessionWithTML;
    session = incrementTurn(session) as SessionWithTML;

    // 7.5. Apply Base Metabolic Rate (BMR) - deduct energy per turn
    session = applyBaseMetabolicRate(session);

    // Check if energy depleted after BMR deduction
    if (isEnergyDepleted(session)) {
      session = forceInterruptMode(session, 1, 'Energy depleted after metabolic deduction. System interrupted.');
    }

    updateSession(session);

    // 8. Emit UI update
    if (emitUIUpdates) {
      yield this.createUIUpdateEvent(tmlState, atomicTML);
    }

    // 9. Emit final event
    const finalEvent = this.createFinalEvent(session as ISession, normalizedFinal.json, {
      requestMessages: messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),
      responseRaw: accumulatedContent,
      responseFrame: normalizedFinal.frame,
      atomicTML, // Include the refined TML in the final event data
      subAgentPool: architectResult ? [{
        name: 'UI-Architect',
        requestMessages: architectResult.messages || [],
        responseRaw: JSON.stringify({
          thought: architectResult.thought,
          atomicTML: architectResult.atomicTML
        }),
        responseParsed: architectResult
      }] : []
    });
    if (finalUsage) {
      finalEvent.usage = finalUsage;
    }
    yield finalEvent;
  }

  private createThinkingEvent(): ThinkingEvent {
    return {
      type: 'thinking',
      timestamp: Date.now(),
      thought: 'Processing with TML perception loop...',
      step: 1,
      totalSteps: 1,
    };
  }

  private createTokenEvent(
    token: string,
    accumulated: string,
    isThought: boolean
  ): LLMTokenEvent {
    return {
      type: 'llm_token',
      timestamp: Date.now(),
      token,
      accumulatedContent: accumulated,
      isThought,
    };
  }

  private createUIUpdateEvent(tmlState: ITMLState, tmlContent: string): UIUpdateEvent {
    return {
      type: 'ui_update',
      timestamp: Date.now(),
      uiState: convertTMLToUIState(tmlState),
      rootNode: { type: 'box', props: { content: tmlContent } },
    };
  }

  private createFinalEvent(
    session: ISession,
    content: string,
    contextPool?: FinalEvent['contextPool']
  ): FinalEvent {
    return {
      type: 'final',
      timestamp: Date.now(),
      session,
      success: true,
      finalContent: content,
      contextPool,
    };
  }

  // ==========================================
  // Public API
  // ==========================================

  createSession(context?: Record<string, unknown>): ISession {
    const session = createSession({ context });
    const emptyTML = '<Box border="single"><Text>Welcome to AIOS</Text></Box>';
    const tmlState = renderTMLWithDiagnostics(emptyTML);

    return updateSessionWithTML(session, tmlState) as ISession;
  }

  getConfig(): AgentConfig {
    return { ...this.config };
  }

  updateConfig(updates: Partial<AgentConfig>): void {
    this.config = { ...this.config, ...updates };
    this.llmClient.updateConfig(this.config);
  }
}

// ==========================================
// Factory Functions
// ==========================================

function createDefaultTMLState(): ITMLState {
  const content = '<Box border="single"><Text>Welcome to AIOS</Text></Box>';
  const parser = new StreamingTMLParser();
  parser.feed(content);
  parser.flush();

  const textContent = content.replace(/<[^>]+>/g, '');
  const nonSpaceChars = textContent.replace(/\s/g, '').length;
  const pixelDensity = calculatePixelDensity(nonSpaceChars);

  return {
    type: 'tml',
    content,
    snapshot: parser.getSnapshot(),
    ansi: parser.getFrame(),
    metadata: {
      pixelDensity,
      visualHeat: 0,
      lastUpdated: Date.now(),
    },
  };
}

export function createTMLSession(context?: Record<string, unknown>): ISession {
  const session = createSession({ context });
  const tmlState = createDefaultTMLState();

  return {
    ...session,
    tml: tmlState,
    lastSnapshot: tmlState.snapshot,
    ui: convertTMLToUIState(tmlState),
  } as ISession;
}

export function createTMLAgent(config?: Partial<AgentConfig>): TMLAgent {
  return new TMLAgent(config);
}

export function isTMLSession(session: ISession): boolean {
  const sessionWithTML = session as SessionWithTML;
  return 'tml' in session && isTMLState(getTMLState(sessionWithTML));
}

export function getTMLStateFromSession(session: ISession): ITMLState | undefined {
  return getTMLState(session);
}
