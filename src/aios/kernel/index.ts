// Kernel module exports

// Agent
export { AIOSAgent, createAgent } from './agent';

// Session
export {
  SessionManager,
  createSession,
  incrementTurn,
  consumeEnergy,
  increaseHeat,
  isEnergyDepleted,
  forceInterruptMode,
} from './session';

// Stores
export {
  InMemorySessionStore,
  FileSessionStore,
  DrizzleSessionStore,
} from './stores';

// Types
export type { AgentConfig, AgentInput, AgentOutput, ToolResult } from './types';

// Diagnostics
export { KernelDiagnostics as Diagnostics } from './diagnostics';
export { runThresholdAudit } from './threshold-audit';
