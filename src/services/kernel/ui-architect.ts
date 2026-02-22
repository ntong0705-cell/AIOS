/**
 * UI-Architect Sub-Agent
 *
 * Translates semantic UI descriptions to atomic TML (PA-TML) using the
 * three-primitive system: Box, Text, Slot.
 *
 * This agent acts as a layout engine that converts high-level component
 * intents into constraint-based atomic TML with semantic tokens.
 */

import { OpenAI } from 'openai';
import {
  TERMINAL,
  SEMANTIC_TOKENS,
  TML_TAGS,
  type SemanticColor,
  type SemanticWidth,
  type SemanticHeight,
} from '@/schemas';

// ==========================================
// Configuration Types
// ==========================================

/**
 * Configuration for the UI-Architect sub-agent
 */
export interface UIArchitectConfig {
  /** LLM model to use for translation */
  model: string;
  /** API key for the LLM provider */
  apiKey?: string;
  /** Temperature for generation (0-2) */
  temperature?: number;
  /** Maximum tokens per response */
  maxTokens?: number;
}

// ==========================================
// Semantic TML Types
// ==========================================

/**
 * Semantic component types supported by the UI-Architect
 */
export type SemanticComponentType = 'button' | 'input' | 'list' | 'card' | 'progress';

/**
 * Component state variants
 */
export type ComponentState = 'default' | 'focused' | 'disabled';

/**
 * A semantic component description
 */
export interface SemanticComponent {
  /** Component type */
  type: SemanticComponentType;
  /** Optional unique identifier */
  id?: string;
  /** Display label or placeholder */
  label?: string;
  /** Current state */
  state?: ComponentState;
  /** Nested child components */
  children?: SemanticComponent[];
}

/**
 * Semantic TML input structure
 */
export interface SemanticTML {
  /** High-level UI intent description */
  intent: string;
  /** Component hierarchy */
  components: SemanticComponent[];
}

// ==========================================
// Atomic TML Types
// ==========================================

/**
 * Output structure from UI-Architect translation
 */
export interface AtomicTMLOutput {
  /** Reasoning process for the translation */
  thought: string;
  /** Atomic TML markup using Box, Text, Slot primitives */
  atomicTML: string;
  /** Optional semantic id -> slot id mapping for auditability */
  mappingReport?: Array<{ semanticId: string; slotId: string; componentType: string }>;
  /** Optional self-check result produced by UI-Architect */
  validation?: {
    isAtomicOnly: boolean;
    idsPreserved: boolean;
    violations: string[];
    sourceWasPreNormalized?: boolean;
    preNormalizeRepairCount?: number;
  };
  /** Context messages sent to the architect */
  messages?: Array<{ role: string; content: string }>;
}

// ==========================================
// UI-Architect System Prompt
// ==========================================

/**
 * System prompt for the UI-Architect sub-agent.
 *
 * Defines the role, atomic primitives, molecular templates,
 * and constraints for translating semantic UI to atomic TML.
 */
export const UI_ARCHITECT_PROMPT = `You are the UI-Architect sub-agent for AIOS.

## ROLE
Translate semantic UI descriptions into atomic TML (Terminal Markup Language) using only 3 primitives.
You own visual refinement (spacing, color, hierarchy), while GODAgent owns intent and interaction semantics.

## ATOMIC PRIMITIVES (PA-TML)

### 1. Box
Container with layout and styling constraints.
Attributes:
- w: width token (${Object.values(SEMANTIC_TOKENS.WIDTH).join(', ')})
- h: height token (${Object.values(SEMANTIC_TOKENS.HEIGHT).join(', ')})
- dir: direction (${Object.values(SEMANTIC_TOKENS.DIR).join(', ')})
- align: alignment (${Object.values(SEMANTIC_TOKENS.ALIGN).join(', ')})
- gap: spacing (${Object.values(SEMANTIC_TOKENS.GAP).join(', ')})
- p: padding (${Object.values(SEMANTIC_TOKENS.PADDING).join(', ')})
- border: style (single, double, round, none)
- c: color token (${Object.values(SEMANTIC_TOKENS.COLOR).join(', ')})

### 2. Text
Text content with styling.
Attributes:
- c: color token
- bold: "true" | "false"
- dim: "true" | "false"

### 3. Slot
Dynamic content injection point.
Attributes:
- id: unique identifier for the slot
- fallback: default content if slot empty

## MOLECULAR TEMPLATES

### Button
<Slot id="${'${id}'}">
  <Box border="single" p="p-1" c="c-1" align="align-c">
    <Text>${'${label}'}</Text>
  </Box>
</Slot>

### Input
<Box border="single" p="p-1" w="w-f">
  <Text dim="true">${'${placeholder}'}</Text>
  <Slot id="${'${id}'}" fallback="" />
</Box>

### List (Vertical)
<Box border="single" p="p-1" dir="dir-c" gap="gap-1">
  <Text bold="true" c="c-1">[ ${'${title}'} ]</Text>
  <Box dir="dir-c">
    ${'${items.map(i => `<Text>- ${i}</Text>`).join("")}'}
  </Box>
</Box>

### Table
<Box border="double" p="p-1" dir="dir-c">
  <Box dir="dir-r" border="single" c="c-1">
    ${'${headers.map(h => `<Box w="w-f"><Text bold="true">${h}</Text></Box>`).join("")}'}
  </Box>
  <Box dir="dir-c">
    ${'${rows.map(r => `<Box dir="dir-r">${r.map(cell => `<Box w="w-f"><Text>${cell}</Text></Box>`).join("")}</Box>`).join("")}'}
  </Box>
</Box>

### Tabs
<Box dir="dir-c" w="w-f">
  <Box dir="dir-r" gap="gap-1">
    ${'${tabs.map(t => `<Slot id="${t.id}"><Box border="single" c="${t.active ? "c-1" : "c-5"}"><Text>${t.label}</Text></Box></Slot>`).join("")}'}
  </Box>
  <Box border="single" p="p-1" w="w-f">
    <Slot id="tab-content" />
  </Box>
</Box>

### Progress
<Box border="none" w="w-f" dir="dir-r">
  <Box border="none" c="c-2" w="w-f" h="h-h">
    <Text>${'${filledBar}'}</Text>
  </Box>
  <Text>${'${percent}'}%</Text>
</Box>

## CONSTRAINTS

- Terminal: ${TERMINAL.WIDTH} columns × ${TERMINAL.HEIGHT} rows
- Use ONLY semantic tokens for layout (no pixel values)
- Prefer HUG (w-h, h-h) for content-sized elements
- Use FULL (w-f, h-f) for container expansion
- Keep nesting depth ≤ 5 for performance
- All colors MUST use semantic tokens (c-1 through c-5)
- Output MUST contain only Box, Text, and Slot tags

## INTERACTION PRESERVATION (STRICT)
- Every interactive semantic component (Button/Input/Tabs item) MUST become a Slot.
- Slot id MUST preserve GODAgent semantic id exactly.
- Never drop, rename, or merge interactive ids.
- If source semantic UI has ids, all ids must exist in output Slot ids.

## OUTPUT FORMAT

Respond with a single JSON object:
{
  "thought": "Brief reasoning about layout decisions",
  "atomicTML": "<Box>...</Box>",
  "mappingReport": [{"semanticId":"btn_save","slotId":"btn_save","componentType":"Button"}],
  "validation": {"isAtomicOnly":true,"idsPreserved":true,"violations":[]}
}

Do not include any text outside the JSON object.`;

// ==========================================
// Default Configuration
// ==========================================

const DEFAULT_CONFIG: Partial<UIArchitectConfig> = {
  model: process.env.AIOS_MODEL || process.env.SILICONFLOW_MODEL || 'Pro/MiniMaxAI/MiniMax-M2.1',
  temperature: 0.3,
  maxTokens: 2048,
};

// ==========================================
// UI-Architect Agent Class
// ==========================================

/**
 * UI-Architect sub-agent for translating semantic TML to atomic TML.
 *
 * This agent uses an LLM to convert high-level UI descriptions into
 * constraint-based atomic TML using the three-primitive system.
 */
export class UIArchitectAgent {
  private config: UIArchitectConfig;
  private client: OpenAI;

  /**
   * Create a new UI-Architect agent
   */
  constructor(config: Partial<UIArchitectConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config } as UIArchitectConfig;
    this.client = this.createOpenAIClient();
  }

  /**
   * Translate a semantic UI intent to atomic TML
   *
   * @param intent - High-level UI description
   * @param context - Optional context for the translation
   * @returns Detailed output including TML and context pool
   */
  async translateFull(intent: string, context?: Record<string, unknown>): Promise<AtomicTMLOutput> {
    const userPrompt = this.buildUserPrompt(intent, context);
    const messages = [
      { role: 'system', content: UI_ARCHITECT_PROMPT },
      { role: 'user', name: 'GODAgent', content: userPrompt },
    ];

    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      temperature: this.config.temperature,
      max_tokens: this.config.maxTokens,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('UI-Architect: LLM returned empty response');
    }

    const parsed = this.parseResponse(content);
    return {
      ...parsed,
      messages,
    };
  }

  /**
   * Translate a semantic UI intent to atomic TML (legacy wrapper)
   *
   * @param intent - High-level UI description
   * @param context - Optional context for the translation
   * @returns Atomic TML string
   */
  async translate(intent: string, context?: Record<string, unknown>): Promise<string> {
    const result = await this.translateFull(intent, context);
    return result.atomicTML;
  }

  /**
   * Translate a structured semantic TML description to atomic TML
   *
   * @param semantic - Structured semantic TML
   * @returns Atomic TML string
   */
  async translateStructured(semantic: SemanticTML): Promise<string> {
    const intentDescription = this.buildIntentFromSemantic(semantic);
    return this.translate(intentDescription, { components: semantic.components });
  }

  /**
   * Build the user prompt for translation
   *
   * @param intent - UI intent description
   * @param context - Optional context
   * @returns Formatted user prompt
   */
  private buildUserPrompt(intent: string, context?: Record<string, unknown>): string {
    const parts: string[] = [];

    parts.push(`## UI Intent`);
    parts.push(intent);

    if (context && Object.keys(context).length > 0) {
      parts.push(`\n## Context`);
      parts.push(JSON.stringify(context, null, 2));
    }

    parts.push(`\n## Task`);
    parts.push(`Translate the above UI intent into atomic TML using Box, Text, and Slot primitives.`);
    parts.push(`Preserve all interactive ids exactly as Slot ids.`);
    parts.push(`Respond with JSON containing "thought", "atomicTML", "mappingReport", and "validation" fields.`);

    return parts.join('\n');
  }

  /**
   * Build a natural language intent from structured semantic TML
   *
   * @param semantic - Structured semantic TML
   * @returns Natural language intent description
   */
  private buildIntentFromSemantic(semantic: SemanticTML): string {
    const parts: string[] = [semantic.intent];

    if (semantic.components.length > 0) {
      parts.push('\nComponents:');
      for (const comp of semantic.components) {
        parts.push(this.describeComponent(comp, 1));
      }
    }

    return parts.join('\n');
  }

  /**
   * Recursively describe a component for the intent
   *
   * @param component - Semantic component
   * @param depth - Nesting depth for indentation
   * @returns Component description
   */
  private describeComponent(component: SemanticComponent, depth: number): string {
    const indent = '  '.repeat(depth);
    const parts: string[] = [];

    let description = `${component.type}`;
    if (component.id) description += ` #${component.id}`;
    if (component.label) description += `: "${component.label}"`;
    if (component.state && component.state !== 'default') {
      description += ` [${component.state}]`;
    }

    parts.push(`${indent}- ${description}`);

    if (component.children) {
      for (const child of component.children) {
        parts.push(this.describeComponent(child, depth + 1));
      }
    }

    return parts.join('\n');
  }

  /**
   * Parse the LLM response into structured output
   *
   * @param content - Raw LLM response
   * @returns Parsed atomic TML output
   */
  private parseResponse(content: string): AtomicTMLOutput {
    try {
      const parsed = JSON.parse(content);

      if (!parsed.atomicTML || typeof parsed.atomicTML !== 'string') {
        throw new Error('Missing or invalid "atomicTML" field in response');
      }

      return {
        thought: parsed.thought || '',
        atomicTML: parsed.atomicTML,
        mappingReport: Array.isArray(parsed.mappingReport)
          ? parsed.mappingReport.filter((item: unknown) =>
            typeof item === 'object'
            && item !== null
            && typeof (item as Record<string, unknown>).semanticId === 'string'
            && typeof (item as Record<string, unknown>).slotId === 'string'
            && typeof (item as Record<string, unknown>).componentType === 'string'
          ) as Array<{ semanticId: string; slotId: string; componentType: string }>
          : undefined,
        validation: parsed.validation && typeof parsed.validation === 'object'
          ? {
            isAtomicOnly: Boolean((parsed.validation as Record<string, unknown>).isAtomicOnly),
            idsPreserved: Boolean((parsed.validation as Record<string, unknown>).idsPreserved),
            violations: Array.isArray((parsed.validation as Record<string, unknown>).violations)
              ? ((parsed.validation as Record<string, unknown>).violations as unknown[])
                .filter((v) => typeof v === 'string') as string[]
              : [],
            sourceWasPreNormalized: typeof (parsed.validation as Record<string, unknown>).sourceWasPreNormalized === 'boolean'
              ? Boolean((parsed.validation as Record<string, unknown>).sourceWasPreNormalized)
              : undefined,
            preNormalizeRepairCount: typeof (parsed.validation as Record<string, unknown>).preNormalizeRepairCount === 'number'
              ? Number((parsed.validation as Record<string, unknown>).preNormalizeRepairCount)
              : undefined,
          }
          : undefined,
      };
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`UI-Architect: Invalid JSON response: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Create the OpenAI client with SiliconFlow configuration
   *
   * @returns Configured OpenAI client
   */
  private createOpenAIClient(): OpenAI {
    const apiKey =
      this.config.apiKey ??
      process.env.SILICONFLOW_API_KEY ??
      process.env.OPENAI_API_KEY ??
      process.env.NVIDIA_API_KEY;

    const baseURL =
      process.env.SILICONFLOW_BASE_URL ??
      process.env.OPENAI_BASE_URL ??
      'https://api.siliconflow.cn/v1';

    if (!apiKey) {
      throw new Error(
        'UI-Architect: API key is required. Set SILICONFLOW_API_KEY or other supported environment variable.'
      );
    }

    return new OpenAI({ apiKey, baseURL });
  }

  /**
   * Get current configuration
   */
  getConfig(): UIArchitectConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   * Only recreates the OpenAI client if API-relevant config changes
   */
  updateConfig(updates: Partial<UIArchitectConfig>): void {
    const needsNewClient = updates.apiKey !== undefined;
    this.config = { ...this.config, ...updates };
    if (needsNewClient) {
      this.client = this.createOpenAIClient();
    }
  }
}

// ==========================================
// Factory Functions
// ==========================================

/**
 * Create a new UI-Architect agent with default configuration
 */
export function createUIArchitectAgent(
  config?: Partial<UIArchitectConfig>
): UIArchitectAgent {
  return new UIArchitectAgent(config);
}

/**
 * Quick translate function for one-off conversions
 */
export async function translateToAtomicTML(
  intent: string,
  config?: Partial<UIArchitectConfig>
): Promise<string> {
  const agent = new UIArchitectAgent(config);
  return agent.translate(intent);
}

/**
 * Translate structured semantic TML to atomic TML
 */
export async function semanticToAtomicTML(
  semantic: SemanticTML,
  config?: Partial<UIArchitectConfig>
): Promise<string> {
  const agent = new UIArchitectAgent(config);
  return agent.translateStructured(semantic);
}
