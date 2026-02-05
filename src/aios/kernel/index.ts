/**
 * AIOS Kernel
 * Public exports for the AIOS kernel module.
 *
 * Architecture:
 * - KQV Decoupling: providers/ module for LLM abstraction
 * - Tool Integration: tools/ module for system operations
 * - State Management: Enhanced state with reasoning and error handling
 * - Runtime: Singleton pattern for API optimization
 */

// Core exports
export {
  AIOSKernel,
  createKernelFromEnv,
  getKernelInstance,
  clearKernelInstance,
} from './runtime';
export type { KernelConfig } from './runtime';

// State exports
export {
  createInitialState,
  ERROR_SCREEN,
  INITIAL_SCREEN,
  StateAnnotation,
  addReasoningStep,
  recordToolCall,
  setError,
  clearError,
  updateSessionActivity,
} from './state';
export type {
  AIOSState,
  ReasoningStep,
  ToolCall,
  ErrorState,
  SessionMetadata,
} from './state';

// LLM Provider exports (KQV Architecture)
export {
  generateStructuredOutput,
  createScreenGenerationPrompt,
} from './llm';
export type { LLMConfig } from './llm';

// Provider exports
export {
  VercelAIProvider,
  NVIDIAProvider,
  globalProviderRegistry,
  registerBuiltinProviders,
} from './providers';
export type {
  LLMProvider,
  ProviderConfig,
  GenerationResult,
  TokenUsage,
} from './providers';

// Tool exports
export {
  globalToolRegistry,
  registerSystemTools,
  getSystemStatusTool,
  readFileTool,
  writeFileTool,
  listDirectoryTool,
  queryContextTool,
  updateContextTool,
} from './tools';
export type { AIOSTool, ToolContext, ToolResult } from './tools';

// Node exports (for testing/advanced use)
export {
  reasoningNode,
  generationNode,
  toolNode,
  errorRecoveryNode,
} from './nodes';
export type { NodeContext } from './nodes';
