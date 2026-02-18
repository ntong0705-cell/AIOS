// Kernel module exports - strictly kernel-layer only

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

// Message Building
export { buildLLMMessages } from './message-build';
export type { BuildMessagesInput, BuildMessagesOutput } from './message-build';

// System Prompt
export { buildSystemPrompt } from './system-prompt';

// Diagnostics
export { KernelDiagnostics as Diagnostics } from './diagnostics';
export { runThresholdAudit } from './threshold-audit';
