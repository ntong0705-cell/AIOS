/**
 * AIOS Kernel LLM Providers
 * Centralized exports for all LLM provider implementations.
 */

// Base interfaces and registry
export {
  type LLMProvider,
  type ProviderConfig,
  type GenerationResult,
  type TokenUsage,
  type ProviderFactory,
  ProviderRegistry,
  globalProviderRegistry,
} from './base';

// Vercel AI SDK implementation
export {
  VercelAIProvider,
  NVIDIAProvider,
} from './vercel-ai-sdk';

// Re-export factory registration helper
import { globalProviderRegistry } from './base';
import { VercelAIProvider, NVIDIAProvider } from './vercel-ai-sdk';

/**
 * Register all built-in providers
 * Call this once at application startup
 */
export function registerBuiltinProviders(): void {
  globalProviderRegistry.register('vercel-ai', (config) => new VercelAIProvider(config));
  globalProviderRegistry.register('openai', (config) => new VercelAIProvider(config));
  globalProviderRegistry.register('nvidia', (config) => new NVIDIAProvider(config));
}
