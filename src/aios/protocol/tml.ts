/**
 * TML Protocol Types and Utilities
 *
 * Re-export shim: All types now live in @/schemas/tml
 * This file maintains backward compatibility during migration.
 */
export {
  isTMLState,
  isTMLAction,
  TML_PROMPT_MINIMAL,
} from '@/schemas/tml';

export type {
  IVisualHeat,
  IMetabolicImpact,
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
} from '@/schemas/tml';

// ==========================================
// Cross-layer Type Re-exports
// ==========================================
// These types originate in the TML layer but are consumed by kernel.
// Re-exporting through protocol keeps the dependency direction clean:
// protocol → tml → kernel (kernel imports from protocol, not tml directly)

export type { RefRegistry } from '../tml/ref-registry';
export type { StyleUsage } from '../tml/style-tracker';
