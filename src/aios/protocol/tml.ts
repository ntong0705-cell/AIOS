/**
 * TML (Terminal Markup Language) Protocol Module
 *
 * This module re-exports all TML types and utilities from the declaration file.
 * It provides runtime implementations for type guards and constants.
 */

// Re-export all types from the declaration file
export type {
  TerminalDimensions,
  MetabolismConfig,
  IVisualHeat,
  ITMLState,
  TMLMessageRole,
  TMLMessage,
  TMLPerceptionSnapshot,
  IRenderTMLAction,
  IExecSysAction,
  TMLAgentAction,
  TMLTag,
  ITMLBoxAttrs,
  ITMLStackAttrs,
  ITMLRefAttrs,
  ITMLTextAttrs,
  ITMLListAttrs,
  ITMLInputAttrs,
  ITMLParseResult,
  ITMLNode,
  ANSIFrameType,
  ANSIFrame,
} from './tml.d';

// Re-export constants and utilities from constants.ts (single source of truth)
export {
  TERMINAL,
  METABOLISM,
  calculateVisualHeat,
  isHighDensity,
  calculatePixelDensity,
  validateDimensions,
} from './constants';

// Runtime type guards (re-implemented for JS compatibility)
import type { ITMLState, TMLAgentAction } from './tml.d';

/**
 * Type guard to check if state is TML state
 */
export function isTMLState(state: unknown): state is ITMLState {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as ITMLState).type === 'tml'
  );
}

/**
 * Type guard for TML agent actions
 */
export function isTMLAction(action: unknown): action is TMLAgentAction {
  return (
    typeof action === 'object' &&
    action !== null &&
    'type' in action &&
    ((action as TMLAgentAction).type === 'RENDER_TML' ||
      (action as TMLAgentAction).type === 'EXEC_SYS')
  );
}

// Re-export prompt variants from tml-system.ts for convenience
export {
  TML_SYSTEM_PROMPT,
  TML_SYSTEM_PROMPT_COMPACT,
  TML_PROMPT_MINIMAL,
  TML_PROMPT_DESIGNER,
  TML_PROMPT_DEBUG,
  TML_INSTRUCTION_FRAGMENTS,
  createPerceptionSnapshot,
  createMetabolismStatus,
  createTMLPrompt,
} from '../prompts/tml-system';
