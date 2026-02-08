/**
 * AIOS Kernel Module
 *
 * The brain of the AIOS system. Implements a ReAct loop agent that:
 * 1. Understands user input and conversation history
 * 2. Generates VDOM state updates via tool calls
 * 3. Maintains session state between turns
 *
 * @example
 * ```typescript
 * import { createAgent, createSession, SessionManager } from './kernel';
 *
 * // Create agent and session
 * const agent = createAgent({ model: 'gpt-4o-mini' });
 * const session = createSession();
 *
 * // Process user input
 * const result = await agent.process({
 *   message: 'Show a welcome screen',
 *   session,
 * });
 *
 * // Execute the generated actions
 * for (const action of result.actions) {
 *   console.log('Action:', action.type, action.payload);
 * }
 * ```
 */

// ==========================================
// Core Agent
// ==========================================

export {
  AIOSAgent,
  ReActAgent,
  createAgent,
  createReActAgent,
  createOpenAIAgent,
  createNVIDIAAgent,
} from './agent';

// ==========================================
// TML Agent (Perception Loop)
// ==========================================

export {
  TMLAgent,
  createTMLAgent,
  createTMLSession,
  isTMLSession,
  getTMLStateFromSession,
  extractTMLFromResponse,
  extractExecSysFromResponse,
  calculateVisualHeat,
  type TMLOutput,
  type TMLStreamEvent,
} from './agent-tml';

export {
  Courier,
  type Mail,
  type Receipt,
} from './courier';

export {
  injectSnapshot,
  createPerceptionBlock,
  extractSnapshotFromBlock,
  convertTMLMessagesToLLMMessages,
  attachSnapshotToMessage,
  type LLMMessage,
} from './snapshot-inject';

// ==========================================
// Session Management
// ==========================================

// Factory functions
export {
  createSession,
  generateSessionId,
  isValidSessionId,
  SESSION_ID_PATTERN,
  createDefaultUIState,
  createDefaultMetabolism,
  createDefaultSystemMode,
} from './session/factory';

// Mutation functions
export {
  updateSessionUI,
  addMessageToHistory,
  incrementTurn,
  updateSessionContext,
  updateSystemMode,
  createUserMessage,
  createAssistantMessage,
  createToolMessage,
} from './session/mutations';

// Metabolism functions
export {
  updateMetabolism,
  consumeEnergy,
  increaseHeat,
  updateLoad,
  isEnergyDepleted,
  forceInterruptMode,
} from './session/metabolism';

// Formatters
export {
  formatHistoryForPrompt,
  historyToLangChainMessages,
} from './session/formatters';

// Session Manager
export { SessionManager } from './session/manager';

// ==========================================
// Session Stores
// ==========================================

export type { ISessionStore } from './stores/base';
export { InMemorySessionStore } from './stores/memory';
export { DrizzleSessionStore } from './stores/drizzle';
export { FileSessionStore } from './stores/file';

// ==========================================
// Database Mappers
// ==========================================

export {
  sessionToDB,
  dbToSession,
  messageToDB,
  dbToMessage,
  safeJsonParse,
} from './mappers/db-mappers';

// ==========================================
// Tools
// ==========================================

export {
  // Tool registry
  TOOL_REGISTRY,
  ALL_TOOLS,
  updateUITool,
  sysOpTool,
  navigateTool,
  // Execution
  executeTool,
  toLangChainTools,
  getToolDescriptionsForPrompt,
} from './tools/registry';

export {
  // Action builders
  createUpdateUIAction,
  createSysOpAction,
  createNavigateAction,
} from './tools/action-builders';

export {
  // Executors
  executeUpdateUI,
  executeSysOp,
} from './tools/executors';

export {
  // VDOM helpers
  createTextBox,
  createRow,
  createColumn,
  createErrorComponent,
  createSuccessComponent,
  createList,
  createInput,
} from './tools/vdom-helpers';

// ==========================================
// Prompts
// ==========================================

export {
  SYSTEM_PROMPT,
  COMPACT_SYSTEM_PROMPT,
  REACT_PROMPT_TEMPLATE,
  TOOL_DESCRIPTIONS,
  VDOM_SCHEMA_REFERENCE,
  formatReactPrompt,
  getAllToolDescriptions,
  createSystemPrompt,
} from './prompts';

// ==========================================
// Types
// ==========================================

export type {
  // Agent types
  AgentConfig,
  ReActState,
  AgentInput,
  AgentOutput,
  // Tool types
  ToolDefinition,
  ToolResult,
  ToolCall,
  // Session types
  SessionOptions,
  // Message types
  Message,
  UserMessage,
  AssistantMessage,
  ToolMessage,
} from './types';


// ==========================================
// Default Export
// ==========================================

export { AIOSAgent as default } from './agent';
