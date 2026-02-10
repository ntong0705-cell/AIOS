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
