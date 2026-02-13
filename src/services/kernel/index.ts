// Kernel module exports

// TML Agent (Primary)
export {
  TMLAgent,
  createTMLAgent,
  createTMLSession,
  isTMLSession,
  getTMLStateFromSession,
  extractTMLFromResponse,
  extractExecSysFromResponse,
  calculateVisualHeat,
} from './agent-tml';

export type {
  TMLOutput,
  TMLStreamEvent,
} from './agent-tml';

// Session
export {
  SessionManager,
  createSession,
  incrementTurn,
  consumeEnergy,
  increaseHeat,
  isEnergyDepleted,
  forceInterruptMode,
} from '@/services/session';

// Stores
export {
  InMemorySessionStore,
  FileSessionStore,
  DrizzleSessionStore,
} from '@/services/stores';

// Types
export type { AgentConfig, AgentInput, ToolResult } from '@/schemas/agent';

// UI-Architect Sub-Agent
export {
  UIArchitectAgent,
  createUIArchitectAgent,
  translateToAtomicTML,
  semanticToAtomicTML,
  UI_ARCHITECT_PROMPT,
} from './ui-architect';

export type {
  UIArchitectConfig,
  SemanticTML,
  SemanticComponent,
  SemanticComponentType,
  ComponentState,
  AtomicTMLOutput,
} from './ui-architect';

// Diagnostics
export { KernelDiagnostics as Diagnostics } from './diagnostics';
export { runThresholdAudit } from './threshold-audit';
