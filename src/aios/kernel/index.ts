// Kernel module exports

// Agent
export { AIOSAgent } from './agent';
export { createAgent } from './agent';

// Session
export { SessionManager } from './session/manager';
export { createSession, incrementTurn } from './session/factory';
export {
  consumeEnergy,
  increaseHeat,
  isEnergyDepleted,
  forceInterruptMode,
} from './session/metabolism';

// Stores
export { InMemorySessionStore } from './stores/memory';
export { FileSessionStore } from './stores/file';
export { DrizzleSessionStore } from './stores/drizzle';

// Types
export type { AgentConfig, AgentInput, AgentOutput, ToolResult } from './types';

// Diagnostics
export { KernelDiagnostics as Diagnostics } from './diagnostics';
export { runThresholdAudit } from './threshold-audit';
