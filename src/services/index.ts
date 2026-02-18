/**
 * Services Layer - Unified Public API
 *
 * This module exports the public API of the services layer.
 * Internal implementation details should not be imported directly.
 */

// ==========================================
// Kernel (Core AI Logic)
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
  buildSystemPrompt,
  buildLLMMessages,
} from './kernel';

export type {
  TMLOutput,
  TMLStreamEvent,
  AgentConfig,
  AgentInput,
  ToolResult,
  BuildMessagesInput,
  BuildMessagesOutput,
  UIArchitectConfig,
  SemanticTML,
  SemanticComponent,
  SemanticComponentType,
  ComponentState,
  AtomicTMLOutput,
} from './kernel';

// ==========================================
// Session Management
// ==========================================
export {
  SessionManager,
  createSession,
  incrementTurn,
  consumeEnergy,
  increaseHeat,
  isEnergyDepleted,
  forceInterruptMode,
} from './session';

// ==========================================
// Session Stores
// ==========================================
export {
  InMemorySessionStore,
  FileSessionStore,
  DrizzleSessionStore,
} from './stores';

export type {
  ISessionStore,
  CacheEntry,
  CacheConfig,
} from './stores';

// ==========================================
// TML (Terminal Markup Language)
// ==========================================
export {
  AnsiBuffer,
  createBuffer,
  StreamingTMLParser,
  parseTML,
  BoxRenderer,
  TextRenderer,
  SlotRenderer,
  getTagRenderer,
  registerTagRenderer,
  renderNodeTree,
  BaseRenderer,
  ColorRenderer,
  EffectRenderer,
  registerStyleRenderers,
  renderTML,
  BORDER_CHARS,
  getTMLDiagnostics,
  setTMLDiagnostics,
} from './tml';

export type {
  AnsiStyle,
  TMLTag,
  TMLNode,
  RenderContext,
  TagRenderer,
  RenderResult,
  BorderStyle,
  DiagnosticsSink,
} from './tml';

// ==========================================
// UI Bridge
// ==========================================
export {
  TMLBridgeImpl,
  createTMLBridge,
  ServerRenderer,
  createServerRenderer,
  createMiniServerRenderer,
} from './ui-bridge';

export type {
  TMLBridge,
  TMLProcessResult,
} from './ui-bridge';

// ==========================================
// Agent Bridge
// ==========================================
export {
  AIOSAgentSDK,
  AIOSDevTools,
  SessionInspector,
  DirectChannelServer,
  DirectChannelClient,
  getDirectChannelServer,
  DirectChannelErrorCode,
  EnhancedCourier,
  SessionPoolManager,
} from './bridge';

export type {
  SDKConfig,
  DevToolsDirectConfig,
  DirectChannelConfig,
  DirectChannelStats,
  DirectChannelClientConfig,
  NotificationType,
  NotificationEvent,
  SendOptions,
  SendResult,
  BridgeConfig,
  Receipt,
  Mail,
} from './bridge';

// ==========================================
// Prompts
// ==========================================
export { TML_SYSTEM_PROMPT, TML_SYSTEM_PROMPT_COMPACT } from './prompts/tml-system';
