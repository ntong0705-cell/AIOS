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
// Session Management
// ==========================================

export {
  // Factory
  createSession,
  generateSessionId,
  createDefaultUIState,
  createDefaultMetabolism,
  createDefaultSystemMode,
  // Updates
  updateSessionUI,
  addMessageToHistory,
  incrementTurn,
  updateSessionContext,
  updateSystemMode,
  // Metabolism
  updateMetabolism,
  consumeEnergy,
  increaseHeat,
  updateLoad,
  isEnergyDepleted,
  forceInterruptMode,
  // Message factories
  createUserMessage,
  createAssistantMessage,
  createToolMessage,
  // Formatting
  formatHistoryForPrompt,
  historyToLangChainMessages,
  // Store
  InMemorySessionStore,
  DrizzleSessionStore,
  SessionManager,
} from './session';

// ==========================================
// Tools
// ==========================================

export {
  // Tool registry
  TOOL_REGISTRY,
  ALL_TOOLS,
  updateUITool,
  sysOpTool,
  // Execution
  executeTool,
  toLangChainTools,
  getToolDescriptionsForPrompt,
  // Schemas
  UpdateUIParamsSchema,
  SysOpParamsSchema,
  // Action builders
  createUpdateUIAction,
  createSysOpAction,
  createNavigateAction,
  // VDOM helpers
  createTextBox,
  createRow,
  createColumn,
  createErrorComponent,
  createSuccessComponent,
} from './tools';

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
  // Core types (re-exported from protocol)
  ISession,
  IUIState,
  IAgentAction,
  IVirtualNode,
  UIComponentType,
  AgentAction,
  UIComponent,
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
  ISessionStore,
  // Message types
  Message,
  UserMessage,
  AssistantMessage,
  ToolMessage,
  SystemMessage,
  BaseMessage,
  // Event types
  KernelEvents,
  EventHandler,
} from './types';

// ==========================================
// VFS
// ==========================================

export type {
  VFSNode,
  VFSNodeType,
  VFSPermission,
  VFSOperation,
  VFSRequest,
  VFSResponse,
  VFSHandler,
} from './vfs';

export {
  VFSDispatcher,
  getVFSDispatcher,
  resetVFSDispatcher,
  parseVFSPath,
  buildVFSPath,
  getParentPath,
  getBasename,
} from './vfs';

// ==========================================
// Streaming Types
// ==========================================

export type {
  StreamEventType,
  BaseStreamEvent,
  ThinkingEvent,
  LLMTokenEvent,
  ToolCallEvent,
  ToolResultEvent,
  UIUpdateEvent,
  FinalEvent,
  ErrorEvent,
  StreamEvent,
  StreamingInput,
  StreamingOptions,
  StreamFrameType,
  StreamFrame,
} from './streaming';

export {
  isThinkingEvent,
  isLLMTokenEvent,
  isToolCallEvent,
  isToolResultEvent,
  isUIUpdateEvent,
  isFinalEvent,
  isErrorEvent,
} from './streaming';

// ==========================================
// Default Export
// ==========================================

export { AIOSAgent as default } from './agent';
