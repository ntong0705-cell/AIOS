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

// Runtime implementations of constants
export const TERMINAL = {
  WIDTH: 30 as const,
  HEIGHT: 20 as const,
  CELLS: 600 as const,
};

export const METABOLISM = {
  TOKEN_WEIGHT: 0.1 as const,
  PIXEL_WEIGHT: 0.05 as const,
  DENSITY_THRESHOLD: 0.8 as const,
  MAX_ENERGY: 100 as const,
  MAX_HEAT: 100 as const,
};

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
