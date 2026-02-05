/**
 * AIOS Kernel LLM Provider Interface
 * Abstract layer for LLM providers following KQV (Kernel-Query-View) architecture.
 * Decouples the kernel logic from specific LLM implementations.
 */

import type { z } from 'zod';
import type { BaseMessage } from '@langchain/core/messages';

/**
 * Token usage information
 */
export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/**
 * Structured generation result
 */
export interface GenerationResult<T> {
  object: T;
  usage: TokenUsage;
  /** Raw response for debugging */
  raw?: unknown;
}

/**
 * LLM Provider Configuration
 */
export interface ProviderConfig {
  /** Model identifier */
  model: string;
  /** API key (optional, falls back to env) */
  apiKey?: string;
  /** Base URL for custom endpoints */
  baseURL?: string;
  /** Temperature for generation (0-1) */
  temperature?: number;
  /** Maximum retry attempts */
  maxRetries?: number;
  /** Timeout in milliseconds */
  timeout?: number;
  /** Additional provider-specific options */
  extra?: Record<string, unknown>;
}

/**
 * Base interface for all LLM providers
 * Implementations must handle:
 * - Structured output generation with Zod schemas
 * - Message-based chat completions
 * - Error handling and retries
 */
export interface LLMProvider {
  /** Provider identifier */
  readonly id: string;

  /** Provider display name */
  readonly name: string;

  /**
   * Generate structured output using a Zod schema
   * @param system - System prompt
   * @param userPrompt - User prompt
   * @param schema - Zod schema for validation
   * @returns Validated object matching the schema
   */
  generateStructured<T extends Record<string, unknown>>(
    system: string,
    userPrompt: string,
    schema: z.ZodSchema<T>
  ): Promise<GenerationResult<T>>;

  /**
   * Generate from message history (for multi-turn conversations)
   * @param messages - Array of LangChain messages
   * @param schema - Zod schema for structured output
   * @returns Validated object matching the schema
   */
  generateFromMessages<T extends Record<string, unknown>>(
    messages: BaseMessage[],
    schema: z.ZodSchema<T>
  ): Promise<GenerationResult<T>>;

  /**
   * Check if provider is properly configured
   */
  isConfigured(): boolean;
}

/**
 * Provider factory type
 */
export type ProviderFactory = (config: ProviderConfig) => LLMProvider;

/**
 * Registry of available providers
 */
export class ProviderRegistry {
  private providers = new Map<string, ProviderFactory>();

  register(id: string, factory: ProviderFactory): void {
    this.providers.set(id, factory);
  }

  create(id: string, config: ProviderConfig): LLMProvider {
    const factory = this.providers.get(id);
    if (!factory) {
      throw new Error(`Unknown provider: ${id}. Available: ${Array.from(this.providers.keys()).join(', ')}`);
    }
    return factory(config);
  }

  list(): string[] {
    return Array.from(this.providers.keys());
  }
}

/** Global provider registry instance */
export const globalProviderRegistry = new ProviderRegistry();
