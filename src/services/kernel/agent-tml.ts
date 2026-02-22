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
import { calculatePixelDensity, TML_TAGS } from '@/schemas/constants';
import { applyBaseMetabolicRate, isEnergyDepleted, forceInterruptMode } from '@/services/session/metabolism';
import { dehydrateAssistantContent, formatSnapshot } from '@/lib/context-utils';
import { dehydrateMessages } from './snapshot-inject';
import { UIArchitectAgent, createUIArchitectAgent, type AtomicTMLOutput } from './ui-architect';
import { classifySemanticIssue, normalizeSemanticUI } from './semantic-ui-filter';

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

interface SemanticPreFilterMeta {
  changed: boolean;
  repairCount: number;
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
const PREFILTER_COUNT_KEY = '__semanticPrefilterCounts';

function parseBooleanEnv(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined) return defaultValue;
  const normalized = raw.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return defaultValue;
}

function parseIntegerEnv(raw: string | undefined, defaultValue: number): number {
  if (!raw) return defaultValue;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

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

const ATOMIC_TAGS = new Set<string>([TML_TAGS.BOX, TML_TAGS.TEXT, TML_TAGS.SLOT]);

function stripTags(content: string): string {
  return content.replace(/<[^>]*>/g, '').trim();
}

function extractAttribute(attributes: string, name: string): string | undefined {
  const match = attributes.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, 'i'));
  return match?.[1];
}

function extractSemanticInteractiveIds(ui: string): Set<string> {
  const ids = new Set<string>();

  const directIdRegex = /<\s*(Button|Input|Slot)\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = directIdRegex.exec(ui)) !== null) {
    ids.add(match[2]);
  }

  const tabsRegex = /<\s*Tabs\b[^>]*\btabs\s*=\s*["']([^"']+)["'][^>]*>/gi;
  while ((match = tabsRegex.exec(ui)) !== null) {
    const tabsValue = match[1];
    const tabIdRegex = /id\s*:\s*['"]([^'"]+)['"]/g;
    let tabMatch: RegExpExecArray | null;
    while ((tabMatch = tabIdRegex.exec(tabsValue)) !== null) {
      ids.add(tabMatch[1]);
    }
  }

  return ids;
}

function extractSlotIds(atomicTML: string): Set<string> {
  const slotIds = new Set<string>();
  const regex = /<\s*Slot\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(atomicTML)) !== null) {
    slotIds.add(match[1]);
  }
  return slotIds;
}

function extractUnknownTags(tml: string): string[] {
  const unknown = new Set<string>();
  const regex = /<\/?\s*([A-Za-z0-9_-]+)\b[^>]*>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(tml)) !== null) {
    if (!ATOMIC_TAGS.has(match[1])) {
      unknown.add(match[1]);
    }
  }
  return Array.from(unknown);
}

function buildInteractiveSlot(id: string, label: string): string {
  const safeId = escapeXml(id);
  const safeLabel = escapeXml(label);
  return `<Slot id="${safeId}"><Box border="single" p="p-1" c="c-1"><Text>${safeLabel}</Text></Box></Slot>`;
}

function repairToAtomicTML(input: string, requiredIds: Set<string>): { atomicTML: string; repairs: string[] } {
  const repairs: string[] = [];
  let output = input || '';
  let autoIdCounter = 0;
  const nextAutoId = (prefix: string) => `${prefix}-${autoIdCounter++}`;

  output = output.replace(
    /<Button\b([^>]*)>([\s\S]*?)<\/Button>/gi,
    (_full, attrs, inner) => {
      const id = extractAttribute(attrs, 'id') || nextAutoId('btn');
      const label = stripTags(inner) || 'Action';
      repairs.push(`Button->Slot(${id})`);
      return buildInteractiveSlot(id, label);
    }
  );

  output = output.replace(
    /<Input\b([^/>]*)\/>/gi,
    (_full, attrs) => {
      const id = extractAttribute(attrs, 'id') || nextAutoId('input');
      const placeholder = extractAttribute(attrs, 'placeholder') || extractAttribute(attrs, 'label') || 'Input';
      repairs.push(`Input->Slot(${id})`);
      return `<Box border="single" p="p-1" w="w-f"><Text dim="true">${escapeXml(placeholder)}</Text>${buildInteractiveSlot(id, placeholder)}</Box>`;
    }
  );

  output = output.replace(
    /<Input\b([^>]*)>([\s\S]*?)<\/Input>/gi,
    (_full, attrs, inner) => {
      const id = extractAttribute(attrs, 'id') || nextAutoId('input');
      const label = stripTags(inner) || extractAttribute(attrs, 'label') || 'Input';
      repairs.push(`Input(paired)->Slot(${id})`);
      return `<Box border="single" p="p-1" w="w-f"><Text dim="true">${escapeXml(label)}</Text>${buildInteractiveSlot(id, label)}</Box>`;
    }
  );

  const unknownTags = extractUnknownTags(output);
  if (unknownTags.length > 0) {
    output = output.replace(/<\/?(?!Box\b|Text\b|Slot\b)[A-Za-z][^>]*>/g, '');
    repairs.push(`Removed non-atomic tags: ${unknownTags.join(',')}`);
  }

  const existingSlotIds = extractSlotIds(output);
  const missing = Array.from(requiredIds).filter((id) => !existingSlotIds.has(id));
  if (missing.length > 0) {
    const missingSlots = missing.map((id) => buildInteractiveSlot(id, id)).join('');
    output = `${output}\n<Box border="none" dir="dir-c" gap="gap-1">${missingSlots}</Box>`;
    repairs.push(`Added missing slot ids: ${missing.join(',')}`);
  }

  if (!/<\s*Box\b/i.test(output)) {
    const content = output.trim() ? output.trim() : '<Text>No UI</Text>';
    output = `<Box border="single" p="p-1" dir="dir-c" gap="gap-1">${content}</Box>`;
    repairs.push('Wrapped content in root Box');
  }

  return { atomicTML: output.trim(), repairs };
}

function buildFailsafeAtomicTML(sourceUI: string, requiredIds: Set<string>): string {
  const title = '<Text c="c-3" bold="true">UI Fallback Mode</Text>';
  const bodyText = stripTags(sourceUI).slice(0, 300);
  const body = bodyText
    ? `<Text c="c-5">${escapeXml(bodyText)}</Text>`
    : '<Text c="c-5">Unable to parse UI intent. Using safe fallback.</Text>';
  const slots = Array.from(requiredIds).map((id) => buildInteractiveSlot(id, id)).join('\n');
  const fallbackSlots = slots || buildInteractiveSlot('fallback_ack', 'Continue');

  return `<Box border="single" p="p-1" dir="dir-c" gap="gap-1">
  ${title}
  ${body}
  <Box border="none" dir="dir-c" gap="gap-1">
    ${fallbackSlots}
  </Box>
</Box>`;
}

function validateAtomicTML(
  atomicTML: string,
  requiredIds: Set<string>
): {
  valid: boolean;
  unknownTags: string[];
  missingIds: string[];
  violations: string[];
} {
  const unknownTags = extractUnknownTags(atomicTML);
  const slotIds = extractSlotIds(atomicTML);
  const missingIds = Array.from(requiredIds).filter((id) => !slotIds.has(id));

  const violations: string[] = [];
  if (unknownTags.length > 0) {
    violations.push(`Non-atomic tags found: ${unknownTags.join(', ')}`);
  }
  if (missingIds.length > 0) {
    violations.push(`Missing Slot ids: ${missingIds.join(', ')}`);
  }

  return {
    valid: violations.length === 0,
    unknownTags,
    missingIds,
    violations,
  };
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

  private logUsage(_usage: UsageWithDetails | undefined): void {
    // Usage metrics can be recorded to diagnostics or telemetry here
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
  private uiArchitect: UIArchitectAgent;
  private semanticPrefilterEnabled: boolean;
  private semanticPrefilterWarnThreshold: number;
  private semanticPrefilterRewriteContext: boolean;

  constructor(config: Partial<AgentConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.llmClient = new LLMClient(this.config);
    this.parser = new StreamingTMLParser();
    this.uiArchitect = createUIArchitectAgent({
      apiKey: this.config.apiKey,
      model: this.config.model,
    });
    this.semanticPrefilterEnabled = parseBooleanEnv(process.env.AIOS_SEMANTIC_PREFILTER_ENABLED, true);
    this.semanticPrefilterWarnThreshold = parseIntegerEnv(process.env.AIOS_SEMANTIC_PREFILTER_WARN_THRESHOLD, 2);
    this.semanticPrefilterRewriteContext = parseBooleanEnv(process.env.AIOS_SEMANTIC_PREFILTER_REWRITE_CONTEXT, true);
  }

  private applySemanticPreFilter(
    session: SessionWithTML,
    rawUI: string
  ): { session: SessionWithTML; ui: string; meta: SemanticPreFilterMeta } {
    if (!this.semanticPrefilterEnabled) {
      return {
        session,
        ui: rawUI,
        meta: { changed: false, repairCount: 0 },
      };
    }

    const normalized = normalizeSemanticUI(rawUI);
    if (!normalized.changed) {
      return {
        session,
        ui: rawUI,
        meta: { changed: false, repairCount: 0 },
      };
    }

    const diagnostics = getDiagnostics();
    diagnostics.logEvent(
      'SEMANTIC_PREFILTER_REPAIR',
      `Semantic UI prefilter repaired ${normalized.repairs.length} item(s)`,
      'INFO',
      {
        turnId: session.turnCount,
        value: normalized.repairs.length,
      }
    );

    const context = (session.context && typeof session.context === 'object')
      ? { ...session.context }
      : {};
    const countsRaw = context[PREFILTER_COUNT_KEY];
    const counts: Record<string, number> = (countsRaw && typeof countsRaw === 'object')
      ? { ...(countsRaw as Record<string, number>) }
      : {};

    for (const issue of normalized.issues) {
      const key = classifySemanticIssue(issue);
      const current = (counts[key] ?? 0) + 1;
      counts[key] = current;

      if (current >= this.semanticPrefilterWarnThreshold) {
        diagnostics.logEvent(
          'SEMANTIC_PREFILTER_WARN',
          `Semantic UI issue repeated (${current}x): ${key}`,
          'WARN',
          {
            turnId: session.turnCount,
            metric: issue.kind,
            issueKey: key,
            value: current,
          }
        );
      }
    }

    context[PREFILTER_COUNT_KEY] = counts;
    return {
      session: { ...session, context } as SessionWithTML,
      ui: normalized.normalizedUI,
      meta: {
        changed: true,
        repairCount: normalized.repairs.length,
      },
    };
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

  private buildUserMessage(ctx: TurnContext): { content: string | Array<{ type: string; [key: string]: unknown }> } {
    let content = ctx.contentParts && ctx.contentParts.length > 0
      ? ctx.contentParts
      : ctx.message;

    if (ctx.isInteraction && typeof content === 'string') {
      content = `[Action: User activated Slot #${content}]`;
    }

    return { content };
  }

  private buildLLMMessagesForTurn(
    ctx: TurnContext,
    session: SessionWithTML,
    snapshot: string | undefined
  ): LLMMessage[] {
    const responseFormat = buildResponseFormat(this.config);
    const extraInstruction = responseFormat?.type === 'json_object'
      ? JSON_MODE_INSTRUCTION
      : undefined;

    const registry = session.tml?.metadata?.traceId
      ? this.parser.getRefRegistry()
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
        registry,
        session,
        metabolicImpact: extractMetabolicImpact(session),
      },
      maxHistoryMessages: this.config.maxHistoryMessages ?? 10,
    });

    return messages;
  }

  private async translateWithUIArchitect(
    ui: string,
    preFilterMeta: SemanticPreFilterMeta = { changed: false, repairCount: 0 }
  ): Promise<{ atomicTML: string; architectResult?: AtomicTMLOutput }> {
    const requiredIds = extractSemanticInteractiveIds(ui);
    const diagnostics = getDiagnostics();

    try {
      const architectResult = await this.uiArchitect.translateFull(ui);
      const initialValidation = validateAtomicTML(architectResult.atomicTML, requiredIds);
      if (initialValidation.valid) {
        const enrichedResult: AtomicTMLOutput = {
          ...architectResult,
          validation: {
            isAtomicOnly: initialValidation.unknownTags.length === 0,
            idsPreserved: initialValidation.missingIds.length === 0,
            violations: [],
            sourceWasPreNormalized: preFilterMeta.changed,
            preNormalizeRepairCount: preFilterMeta.repairCount,
          },
        };
        return { atomicTML: architectResult.atomicTML, architectResult: enrichedResult };
      }

      diagnostics.logEvent(
        'TML_PARSE_ERR',
        `UI-Architect output validation failed: ${initialValidation.violations.join(' | ')}`,
        'WARN',
        {
          tagName: initialValidation.unknownTags[0],
          id: initialValidation.missingIds[0],
        }
      );

      const repaired = repairToAtomicTML(architectResult.atomicTML, requiredIds);
      const repairedValidation = validateAtomicTML(repaired.atomicTML, requiredIds);
      if (repairedValidation.valid) {
        diagnostics.logEvent(
          'TML_FLUSH',
          `UI-Architect output repaired: ${repaired.repairs.join(' | ')}`,
          'INFO',
          { id: Array.from(requiredIds)[0] }
        );
        const enrichedResult: AtomicTMLOutput = {
          ...architectResult,
          atomicTML: repaired.atomicTML,
          validation: {
            isAtomicOnly: true,
            idsPreserved: true,
            violations: [],
            sourceWasPreNormalized: preFilterMeta.changed,
            preNormalizeRepairCount: preFilterMeta.repairCount,
          },
        };
        return { atomicTML: repaired.atomicTML, architectResult: enrichedResult };
      }

      diagnostics.logEvent(
        'TML_PARSE_ERR',
        `UI-Architect repair failed, applying fallback: ${repairedValidation.violations.join(' | ')}`,
        'WARN',
        {
          tagName: repairedValidation.unknownTags[0],
          id: repairedValidation.missingIds[0],
        }
      );
      const fallbackAtomic = buildFailsafeAtomicTML(ui, requiredIds);
      return { atomicTML: fallbackAtomic, architectResult };
    } catch (error) {
      diagnostics.logEvent(
        'TML_PARSE_ERR',
        `UI-Architect translation failed, applying fallback: ${error instanceof Error ? error.message : String(error)}`,
        'WARN'
      );
      const repaired = repairToAtomicTML(ui, requiredIds);
      const repairedValidation = validateAtomicTML(repaired.atomicTML, requiredIds);
      if (repairedValidation.valid) {
        diagnostics.logEvent(
          'TML_FLUSH',
          `Raw semantic UI repaired without architect: ${repaired.repairs.join(' | ')}`,
          'INFO',
          { id: Array.from(requiredIds)[0] }
        );
        return { atomicTML: repaired.atomicTML };
      }

      return { atomicTML: buildFailsafeAtomicTML(ui, requiredIds) };
    }
  }

  private saveAssistantResponse(
    session: SessionWithTML,
    frame: { thought: string; chat: string; ui: string; action: Record<string, unknown> }
  ): SessionWithTML {
    return addMessageToHistory(
      session,
      createAssistantMessage(
        dehydrateAssistantContent({
          thought: frame.thought,
          chat: frame.chat,
          ui: frame.ui,
          action: frame.action,
        })
      )
    ) as SessionWithTML;
  }

  private applyMetabolism(session: SessionWithTML): SessionWithTML {
    session = applyBaseMetabolicRate(session);
    if (isEnergyDepleted(session)) {
      session = forceInterruptMode(session, 1, 'Energy depleted after metabolic deduction. System interrupted.');
    }
    return session;
  }

  private async executeTurn(ctx: TurnContext): Promise<TMLOutput> {
    const snapshot = getSessionSnapshot(ctx.session);

    const { content } = this.buildUserMessage(ctx);
    const userMessage = createUserMessage(content);
    let session: SessionWithTML = addMessageToHistory(ctx.session, userMessage) as SessionWithTML;

    const messages = this.buildLLMMessagesForTurn(ctx, session, snapshot);

    const contextTokens = estimateMessageTokens(messages);
    const scanner = getContextScanner();
    scanner.startCycle(session.id, session.turnCount, contextTokens);

    const response = await this.llmClient.complete(messages);
    const normalized = normalizeSystemFrameResponse(response);
    const preFiltered = this.applySemanticPreFilter(session, normalized.frame.ui);
    session = preFiltered.session;
    const frame = { ...normalized.frame, ui: preFiltered.ui };
    const frameForHistory = this.semanticPrefilterRewriteContext ? frame : normalized.frame;

    const { atomicTML, architectResult } = await this.translateWithUIArchitect(frame.ui, preFiltered.meta);

    const execSysAction = extractExecSysFromResponse(response);

    scanner.recordOutputTokens(atomicTML);

    const renderTraceId = `turn-${session.turnCount}-step-2-render`;
    const tmlState = renderTMLWithDiagnostics(atomicTML, renderTraceId);

    const actions: TMLAgentAction[] = [
      { type: 'RENDER_TML', payload: { tml: atomicTML } },
    ];
    if (execSysAction) {
      actions.push(execSysAction);
    }

    session = updateSessionWithTML(session, tmlState);
    session = this.attachAuditMetrics(session);
    session = this.saveAssistantResponse(session, frameForHistory);
    session = incrementTurn(session);
    session = this.applyMetabolism(session);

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

    const auditMetrics = getContextScanner().completeCycle();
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

  /**
   * Prepare stream turn setup - extracts common setup logic from executeStreamTurn.
   */
  private async prepareStreamTurn(
    ctx: TurnContext,
    options: StreamingOptions
  ): Promise<{
    session: SessionWithTML;
    messages: LLMMessage[];
    responseFormat: unknown;
  }> {
    const { content } = this.buildUserMessage(ctx);
    const userMessage = createUserMessage(content);
    const session: SessionWithTML = addMessageToHistory(ctx.session, userMessage) as SessionWithTML;

    const messages = this.buildLLMMessagesForTurn(ctx, session, getSessionSnapshot(ctx.session));

    // Reset parser for new stream
    this.parser.reset();

    const responseFormat = buildResponseFormat(this.config);

    return { session, messages, responseFormat };
  }

  /**
   * Process tool calls and update session.
   */
  private async processStreamToolCalls(
    toolCallAccumulator: Map<string, {
      id: string;
      index: number;
      type?: 'function';
      function: { name?: string; arguments?: string };
    }>,
    session: SessionWithTML,
    emitToolCalls: boolean
  ): Promise<{ session: SessionWithTML; events: StreamEvent[] }> {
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

    let updatedSession = session;
    const events: StreamEvent[] = [];

    if (assembledToolCalls.length > 0) {
      const { actions, toolResults } = await processStreamToolCalls(
        assembledToolCalls,
        session as ISession,
        { emitToolCalls },
        (event) => events.push(event)
      );

      updatedSession = applyUIUpdates(updatedSession, actions) as SessionWithTML;
      updatedSession = addToolResultsToHistory(updatedSession, toolResults) as SessionWithTML;
    }

    return { session: updatedSession, events };
  }

  /**
   * Finalize stream turn - creates final state and events.
   */
  private async *finalizeStreamTurn(
    session: SessionWithTML,
    accumulatedContent: string,
    messages: LLMMessage[],
    finalUsage: FinalEvent['usage'] | undefined,
    emitUIUpdates: boolean,
    updateSession: (session: SessionWithTML) => void
  ): AsyncGenerator<StreamEvent> {
    const normalizedFinal = normalizeSystemFrameResponse(accumulatedContent);
    const preFiltered = this.applySemanticPreFilter(session, normalizedFinal.frame.ui);
    session = preFiltered.session;
    const frame = { ...normalizedFinal.frame, ui: preFiltered.ui };
    const frameForHistory = this.semanticPrefilterRewriteContext ? frame : normalizedFinal.frame;
    const { atomicTML, architectResult } = await this.translateWithUIArchitect(frame.ui, preFiltered.meta);

    const tmlState = renderTMLWithDiagnostics(atomicTML);

    let finalSession = updateSessionWithTML(session, tmlState);
    finalSession = this.saveAssistantResponse(finalSession, frameForHistory);
    finalSession = incrementTurn(finalSession) as SessionWithTML;
    finalSession = this.applyMetabolism(finalSession);

    updateSession(finalSession);

    // Emit UI update
    if (emitUIUpdates) {
      yield this.createUIUpdateEvent(tmlState, atomicTML);
    }

    // Emit final event
    const normalizedJson = JSON.stringify({
      thought: frameForHistory.thought,
      chat: frameForHistory.chat,
      ui: frameForHistory.ui,
      action: frameForHistory.action,
    });

    const finalEvent = this.createFinalEvent(finalSession as ISession, normalizedJson, {
      requestMessages: messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),
      responseRaw: accumulatedContent,
      responseFrame: frameForHistory,
      atomicTML,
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

  private async *executeStreamTurn(
    ctx: TurnContext,
    options: StreamingOptions,
    updateSession: (session: SessionWithTML) => void
  ): AsyncGenerator<StreamEvent> {
    const { emitTokens = true, emitThinking = true, emitUIUpdates = true, emitToolCalls = false, signal } = options;

    // 1. Prepare turn setup
    if (emitThinking) yield this.createThinkingEvent();
    if (signal?.aborted) throw new Error('Processing cancelled');

    const { session: initialSession, messages, responseFormat } = await this.prepareStreamTurn(ctx, options);
    let session = initialSession;

    // 2. Stream processing
    const toolCallAccumulator = new Map<string, {
      id: string;
      index: number;
      type?: 'function';
      function: { name?: string; arguments?: string };
    }>();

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
    let accumulatedContent = '';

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

    // 3. Process tool calls
    const { session: sessionAfterTools, events: toolEvents } = await this.processStreamToolCalls(
      toolCallAccumulator,
      session,
      emitToolCalls
    );
    for (const event of toolEvents) {
      yield event;
    }
    session = sessionAfterTools;

    // 4. Finalize turn
    yield* this.finalizeStreamTurn(session, accumulatedContent, messages, finalUsage, emitUIUpdates, updateSession);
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
