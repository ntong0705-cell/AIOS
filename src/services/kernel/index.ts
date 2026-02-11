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
export type { AgentConfig, AgentInput, AgentOutput, ToolResult } from '@/schemas/agent';

// Diagnostics
export { KernelDiagnostics as Diagnostics } from './diagnostics';
export { runThresholdAudit } from './threshold-audit';
