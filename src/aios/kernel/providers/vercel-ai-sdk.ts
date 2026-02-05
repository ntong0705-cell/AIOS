/**
 * Vercel AI SDK Provider Implementation
 * Wraps Vercel AI SDK to implement the LLMProvider interface.
 */

import * as ai from 'ai';
import { generateObject, type GenerateObjectResult } from 'ai';
import { wrapAISDK } from 'langsmith/experimental/vercel';
console.log('[DEBUG] vercel-ai-sdk.ts loaded with langsmith/experimental/vercel');
import { createOpenAI, openai } from '@ai-sdk/openai';
import type { z } from 'zod';
import type { BaseMessage } from '@langchain/core/messages';
import { logger } from '../../bridge/logger';
import {
  type LLMProvider,
  type ProviderConfig,
  type GenerationResult,
  globalProviderRegistry,
} from './base';

/**
 * Error types for structured generation failures
 */
type GenerationErrorType =
  | 'PARSE_ERROR'        // Could not parse JSON from response
  | 'VALIDATION_ERROR'   // Parsed but failed Zod validation
  | 'API_ERROR'          // API call failed
  | 'TIMEOUT_ERROR'      // Request timed out
  | 'UNKNOWN_ERROR';     // Unknown error

interface GenerationError {
  type: GenerationErrorType;
  message: string;
  rawResponse?: string;
  cause?: unknown;
}

/**
 * Vercel AI SDK Provider
 * Supports OpenAI-compatible endpoints including custom base URLs
 */
export class VercelAIProvider implements LLMProvider {
  readonly id = 'vercel-ai';
  readonly name = 'Vercel AI SDK';

  private config: Required<ProviderConfig>;

  constructor(config: ProviderConfig) {
    this.config = {
      model: config.model,
      apiKey: config.apiKey || '',
      baseURL: config.baseURL || '',
      temperature: config.temperature ?? 0.7,
      maxRetries: config.maxRetries ?? 3,
      timeout: config.timeout ?? 30000,
      extra: config.extra || {},
    };
  }

  isConfigured(): boolean {
    return !!this.config.apiKey;
  }

  async generateStructured<T extends Record<string, unknown>>(
    system: string,
    userPrompt: string,
    schema: z.ZodSchema<T>
  ): Promise<GenerationResult<T>> {
    logger.debug('[VercelAIProvider] Generating structured output', {
      model: this.config.model,
      baseURL: this.config.baseURL,
      promptLength: userPrompt.length,
    });

    const enhancedSystem = `${system}

⚠️ CRITICAL JSON OUTPUT INSTRUCTIONS ⚠️
You MUST output ONLY valid JSON matching the provided schema.
- Do NOT include markdown code blocks (no \`\`\`json)
- Do NOT include explanatory text before or after the JSON
- Do NOT include comments in the JSON
- Output ONLY the raw JSON object
- Ensure all string values are properly escaped
- Ensure all required fields are present`;

    let lastError: GenerationError | null = null;
    const maxRetries = this.config.maxRetries ?? 3;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        let provider;
        if (this.config.baseURL || this.config.apiKey) {
          provider = createOpenAI({
            apiKey: this.config.apiKey,
            baseURL: this.config.baseURL,
          });
        } else {
          provider = openai;
        }

        const aiSdk = typeof wrapAISDK === 'function' ? wrapAISDK(ai) : ai;
        const generateFn = aiSdk.generateObject;

        const result: GenerateObjectResult<T> = await generateFn({
          model: provider.chat(this.config.model),
          schema,
          system: enhancedSystem,
          prompt: userPrompt,
          temperature: this.config.temperature,
        });

        logger.debug('[VercelAIProvider] Structured output generated successfully', {
          attempt: attempt + 1,
        });

        return {
          object: result.object,
          usage: {
            promptTokens: result.usage?.promptTokens ?? 0,
            completionTokens: result.usage?.completionTokens ?? 0,
            totalTokens: result.usage?.totalTokens ?? 0,
          },
          raw: result,
        };
      } catch (error: any) {
        const genError = this.classifyError(error);
        lastError = genError;

        // Extract raw response from error if available (Vercel AI SDK often includes it)
        const rawResponse = error.responseBody || error.text || (error as any).raw?.response?.body;
        if (rawResponse && !genError.rawResponse) {
          genError.rawResponse = rawResponse;
        }

        logger.warn('[VercelAIProvider] Generation attempt failed', {
          attempt: attempt + 1,
          maxRetries,
          errorType: genError.type,
          errorMessage: genError.message,
          rawResponse: genError.rawResponse?.substring(0, 500),
        });

        // FALLBACK: If it's a parse error, try manual extraction from the raw response if we have it
        if (genError.type === 'PARSE_ERROR' && genError.rawResponse) {
          try {
            const extracted = this.extractJson(genError.rawResponse);
            if (extracted) {
              logger.info('[VercelAIProvider] Successfully extracted JSON manually from failed response');
              const validated = schema.parse(extracted);
              return {
                object: validated,
                usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
                raw: { manualExtraction: true, originalError: error, rawResponse: genError.rawResponse },
              };
            }
          } catch (fallbackError) {
            logger.warn('[VercelAIProvider] Manual extraction/validation failed', {
              error: fallbackError instanceof Error ? fallbackError.message : String(fallbackError)
            });
          }
        }

        // If this is the last attempt, break
        if (attempt === maxRetries - 1) {
          break;
        }

        // Wait before retry with exponential backoff
        const delay = Math.min(1000 * Math.pow(2, attempt), 5000);
        await this.sleep(delay);
      }
    }

    // All retries exhausted
    logger.error('[VercelAIProvider] All generation attempts failed:', lastError);
    throw this.wrapError(lastError || new Error('All generation attempts failed'));
  }

  // Error pattern matchers: [pattern, type]
  private readonly ERROR_PATTERNS: Array<[string[], GenerationErrorType]> = [
    [['no object generated', 'could not parse'], 'PARSE_ERROR'],
    [['validation', 'invalid'], 'VALIDATION_ERROR'],
    [['timeout', 'etimedout'], 'TIMEOUT_ERROR'],
    [['api', 'http', 'fetch'], 'API_ERROR'],
  ];

  /**
   * Classify error type for better handling
   */
  private classifyError(error: unknown): GenerationError {
    if (!(error instanceof Error)) {
      return {
        type: 'UNKNOWN_ERROR',
        message: String(error),
        cause: error,
      };
    }

    const message = error.message.toLowerCase();

    // Match against patterns
    for (const [patterns, type] of this.ERROR_PATTERNS) {
      if (patterns.some(p => message.includes(p))) {
        return { type, message: error.message, cause: error };
      }
    }

    return {
      type: 'UNKNOWN_ERROR',
      message: error.message,
      cause: error,
    };
  }

  /**
   * Sleep helper for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Manually extract JSON from a string that might contain other text
   */
  private extractJson(text: string): any {
    // Try to find a JSON block in markdown
    const mdMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (mdMatch && mdMatch[1]) {
      try {
        return JSON.parse(mdMatch[1].trim());
      } catch (e) {
        // Fall through to other methods
      }
    }

    // Try to find the first '{' and last '}'
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      const candidate = text.substring(start, end + 1);
      try {
        return JSON.parse(candidate);
      } catch (e) {
        // Try cleaning up common issues like trailing commas before parsing
        const cleaned = candidate
          .replace(/,\s*([}\]])/g, '$1') // remove trailing commas
          .replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '$1'); // remove comments
        try {
          return JSON.parse(cleaned);
        } catch (e2) {
          // Still failed
        }
      }
    }

    return null;
  }

  async generateFromMessages<T extends Record<string, unknown>>(
    messages: BaseMessage[],
    schema: z.ZodSchema<T>
  ): Promise<GenerationResult<T>> {
    // Convert LangChain messages to Vercel AI SDK format
    const systemMsg = messages.find(m => m._getType() === 'system');
    const nonSystemMessages = messages.filter(m => m._getType() !== 'system');

    // Build conversation history as prompt
    const conversationHistory = nonSystemMessages
      .map(m => {
        const role = m._getType() === 'human' ? 'User' : 'Assistant';
        const content = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
        return `${role}: ${content}`;
      })
      .join('\n\n');

    const system = systemMsg?.content as string || 'You are a helpful assistant.';
    const userPrompt = `Based on the following conversation:\n\n${conversationHistory}\n\nPlease provide a structured response.`;

    return this.generateStructured(system, userPrompt, schema);
  }

  private wrapError(error: unknown): Error {
    if (error && typeof error === 'object' && 'type' in error) {
      // Already a GenerationError
      const genError = error as GenerationError;
      const enhanced = new Error(
        `[${this.id}] ${genError.type}: ${genError.message}`
      );
      enhanced.cause = genError.cause;
      (enhanced as any).errorType = genError.type;
      return enhanced;
    }

    if (error instanceof Error) {
      // Enhance error with provider context
      const enhanced = new Error(
        `[${this.id}] ${error.message}`
      );
      enhanced.cause = error;
      return enhanced;
    }

    return new Error(`[${this.id}] Unknown error: ${String(error)}`);
  }
}

/**
 * NVIDIA API Provider
 * Uses Vercel AI SDK with NVIDIA's API endpoint
 */
export class NVIDIAProvider extends VercelAIProvider {
  // @ts-expect-error - Override base class id for different provider type
  readonly id: string = 'nvidia';
  // @ts-expect-error - Override base class name for different provider type
  readonly name: string = 'NVIDIA API';

  constructor(config: ProviderConfig) {
    super({
      ...config,
      baseURL: config.baseURL || 'https://integrate.api.nvidia.com/v1',
    });
  }
}

