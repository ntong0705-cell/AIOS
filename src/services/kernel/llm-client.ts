/**
 * LLM Client - OpenAI-compatible API wrapper
 *
 * Handles LLM client creation and configuration for multiple providers.
 */

import { OpenAI } from 'openai';
import type { AgentConfig } from '@/schemas/agent';
import { TOOLS } from './tool-defs';

// ==========================================
// Agent Configuration Defaults
// ==========================================

export const DEFAULT_CONFIG: AgentConfig = {
  model: process.env.SILICONFLOW_MODEL || 'Pro/MiniMaxAI/MiniMax-M2.1',
  temperature: 0.7,
  maxTokens: 4096,
  structuredOutputs: 'auto',
  jsonModeFallback: true,
  instructionRole: 'system',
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
export function createOpenAIClient(config: AgentConfig): OpenAI {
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
// LLM Client Wrapper
// ==========================================

export class LLMClient {
  constructor(
    private client: OpenAI,
    private config: AgentConfig
  ) {}

  private buildMaxTokenParams(maxTokensOverride?: number): { max_tokens?: number; max_completion_tokens?: number } {
    const maxCompletionTokens = this.config.maxCompletionTokens;
    if (typeof maxCompletionTokens === 'number') {
      return { max_completion_tokens: maxCompletionTokens };
    }

    const maxTokens = maxTokensOverride ?? this.config.maxTokens;
    if (typeof maxTokens === 'number') {
      return { max_tokens: maxTokens };
    }

    return {};
  }

  async call(messages: OpenAIMessage[]): Promise<OpenAI.Chat.ChatCompletionMessage> {
    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      tools: TOOLS,
      tool_choice: 'auto',
      temperature: this.config.temperature,
      ...this.buildMaxTokenParams(),
    });

    const message = response.choices[0]?.message;
    if (!message) {
      throw new Error('LLM returned empty response');
    }

    return message;
  }

  async *stream(
    messages: OpenAIMessage[],
    maxTokens?: number
  ): AsyncGenerator<OpenAI.Chat.ChatCompletionChunk> {
    const stream = await this.client.chat.completions.create({
      model: this.config.model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      tools: TOOLS,
      tool_choice: 'auto',
      temperature: this.config.temperature,
      ...this.buildMaxTokenParams(maxTokens),
      stream: true,
    });

    for await (const chunk of stream) {
      yield chunk;
    }
  }
}

// ==========================================
// Message Types for OpenAI
// ==========================================

export type OpenAIMessage = OpenAI.Chat.ChatCompletionMessageParam;
