/**
 * AIOS Protocol Constants
 *
 * Re-export shim: All constants now live in @/schemas/constants
 * This file maintains backward compatibility during migration.
 */
export {
  TERMINAL,
  METABOLISM,
  TML_SYNTAX,
  TML_TAGS,
  BORDER_STYLES,
  BORDER_CHARS,
  ANSI_COLORS,
  ANSI_ESCAPE_CODES,
  ANSI_RESET,
  PERCEPTION,
  ACTION_TYPES,
  SYSTEM_MODES,
  ROOT_VIEWS,
  REF_FORMATS,
  REF_SYMBOLS,
  calculateVisualHeat,
  isHighDensity,
  calculatePixelDensity,
  validateDimensions,
} from '@/schemas/constants';

export type {
  TerminalDimensions,
  MetabolismConfig,
  TMLTagName,
  BorderStyle,
  AnsiColor,
  ActionType,
  RootView,
  RefFormat,
} from '@/schemas/constants';

// Re-export SystemMode type that was also in constants
export type { SystemMode } from '@/schemas/constants';
