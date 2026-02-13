/**
 * AIOS Protocol Constants
 *
 * Physical constraints and configuration values for the TML (Terminal Markup Language)
 * system. These constants define the immutable boundaries of the 30x20 terminal.
 */

// ==========================================
// 1. Terminal Physical Constraints
// ==========================================

/**
 * Terminal dimensions - these are HARD CONSTRAINTS that cannot be violated.
 * The system operates within an 80x40 character grid (3200 cells total).
 *
 * Design Principle: "Physicalism" - the terminal is a physical device with
 * immutable boundaries. Content exceeding these bounds is HARD-CLIPPED.
 */
export const TERMINAL = {
  /** Width in characters (columns) - 80 chars */
  WIDTH: 80,
  /** Height in characters (rows) - 40 rows */
  HEIGHT: 40,
  /** Total cell count (WIDTH × HEIGHT) */
  CELLS: 3200,
} as const;

/** Terminal dimension type derived from constants */
export type TerminalDimensions = typeof TERMINAL;

// ==========================================
// 2. Metabolism Constants
// ==========================================

/**
 * Metabolism configuration for "Visual Heat" calculation.
 *
 * Energy consumption per turn is calculated as:
 *   Energy = (TokenCount × TOKEN_WEIGHT) + (PixelDensity × PIXEL_WEIGHT × 100)
 *
 * Where:
 *   - TokenCount: Number of tokens in the TML response
 *   - PixelDensity: Ratio of non-space chars to total cells (0.0 - 1.0)
 *
 * High density (>80%) triggers a heat penalty, incentivizing minimal UI design.
 */
export const METABOLISM = {
  /** Energy cost per token (0.1 per token) */
  TOKEN_WEIGHT: 0.1,
  /** Energy cost per pixel density percentage point (0.05 per %) */
  PIXEL_WEIGHT: 0.05,
  /** Density threshold for high-heat warning (>80% triggers penalty) */
  DENSITY_THRESHOLD: 0.8,
  /** Maximum energy capacity (100 units) */
  MAX_ENERGY: 100,
  /** Maximum heat capacity (100 units) */
  MAX_HEAT: 100,
  /** Base heat generation per turn */
  BASE_HEAT: 5,
  /** Heat increase when density threshold exceeded */
  HIGH_DENSITY_HEAT_PENALTY: 15,
  /** Base Metabolic Rate - Energy deducted per interaction round (anti "play dead") */
  BASE_METABOLIC_RATE: 0.5,
} as const;

/** Metabolism configuration type */
export type MetabolismConfig = typeof METABOLISM;

// ==========================================
// 3. TML Syntax Constants
// ==========================================

/**
 * TML tag definitions and delimiters
 */
export const TML_SYNTAX = {
  /** Opening tag delimiter */
  TAG_OPEN: '<',
  /** Closing tag delimiter */
  TAG_CLOSE: '>',
  /** Self-closing tag marker */
  SELF_CLOSE: '/',
  /** Closing tag prefix */
  CLOSE_PREFIX: '</',
  /** Attribute value delimiter */
  ATTR_DELIM: '"',
  /** Attribute assignment operator */
  ATTR_ASSIGN: '=',
} as const;

/**
 * Valid TML tag names - PA-TML (Physical-Atomic TML) 3-primitive system
 * Reduced to atomic primitives: Box, Text, Slot
 */
export const TML_TAGS = {
  /** Container with optional border and layout */
  BOX: 'Box',
  /** Text content */
  TEXT: 'Text',
  /** Slot for dynamic content injection */
  SLOT: 'Slot',
} as const;

/** Valid TML tag name type */
export type TMLTagName = (typeof TML_TAGS)[keyof typeof TML_TAGS];

// ==========================================
// 3b. PA-TML Semantic Tokens
// ==========================================

/**
 * PA-TML Semantic Tokens for atomic layout system.
 *
 * These tokens provide a constraint-based layout system where:
 * - WIDTH/HEIGHT: Define sizing behavior (FULL, HUG, AUTO)
 * - DIR: Flex direction (ROW, COL)
 * - ALIGN: Alignment along main axis (START, CENTER, END)
 * - COLOR: Semantic color palette (PRIMARY, SUCCESS, WARNING, ERROR, MUTED)
 * - GAP: Spacing between children (XS, SM, MD, LG)
 * - PADDING: Internal spacing (XS, SM, MD, LG)
 *
 * Tokens are encoded as compact strings (e.g., 'w-f', 'dir-r') for efficient
 * LLM consumption and parsing.
 */
export const SEMANTIC_TOKENS = {
  /** Width constraints */
  WIDTH: {
    /** Full width - fill parent container (w-f) */
    FULL: 'w-f',
    /** Hug width - fit content (w-h) */
    HUG: 'w-h',
    /** Auto width - let layout engine decide (w-a) */
    AUTO: 'w-a',
  },
  /** Height constraints */
  HEIGHT: {
    /** Full height - fill parent container (h-f) */
    FULL: 'h-f',
    /** Hug height - fit content (h-h) */
    HUG: 'h-h',
    /** Auto height - let layout engine decide (h-a) */
    AUTO: 'h-a',
  },
  /** Direction / Flex direction */
  DIR: {
    /** Row layout - horizontal (dir-r) */
    ROW: 'dir-r',
    /** Column layout - vertical (dir-c) */
    COL: 'dir-c',
  },
  /** Alignment along main axis */
  ALIGN: {
    /** Start alignment (align-s) */
    START: 'align-s',
    /** Center alignment (align-c) */
    CENTER: 'align-c',
    /** End alignment (align-e) */
    END: 'align-e',
  },
  /** Semantic color palette */
  COLOR: {
    /** Primary color (c-1) */
    PRIMARY: 'c-1',
    /** Success color (c-2) */
    SUCCESS: 'c-2',
    /** Warning color (c-3) */
    WARNING: 'c-3',
    /** Error color (c-4) */
    ERROR: 'c-4',
    /** Muted/secondary color (c-5) */
    MUTED: 'c-5',
  },
  /** Gap between children */
  GAP: {
    /** Extra small gap (gap-0) */
    XS: 'gap-0',
    /** Small gap (gap-1) */
    SM: 'gap-1',
    /** Medium gap (gap-2) */
    MD: 'gap-2',
    /** Large gap (gap-3) */
    LG: 'gap-3',
  },
  /** Padding inside container */
  PADDING: {
    /** Extra small padding (p-0) */
    XS: 'p-0',
    /** Small padding (p-1) */
    SM: 'p-1',
    /** Medium padding (p-2) */
    MD: 'p-2',
    /** Large padding (p-3) */
    LG: 'p-3',
  },
} as const;

/** Semantic token value types */
export type SemanticWidth = (typeof SEMANTIC_TOKENS.WIDTH)[keyof typeof SEMANTIC_TOKENS.WIDTH];
export type SemanticHeight = (typeof SEMANTIC_TOKENS.HEIGHT)[keyof typeof SEMANTIC_TOKENS.HEIGHT];
export type SemanticDir = (typeof SEMANTIC_TOKENS.DIR)[keyof typeof SEMANTIC_TOKENS.DIR];
export type SemanticAlign = (typeof SEMANTIC_TOKENS.ALIGN)[keyof typeof SEMANTIC_TOKENS.ALIGN];
export type SemanticColor = (typeof SEMANTIC_TOKENS.COLOR)[keyof typeof SEMANTIC_TOKENS.COLOR];
export type SemanticGap = (typeof SEMANTIC_TOKENS.GAP)[keyof typeof SEMANTIC_TOKENS.GAP];
export type SemanticPadding = (typeof SEMANTIC_TOKENS.PADDING)[keyof typeof SEMANTIC_TOKENS.PADDING];

/** All semantic token values as a union type */
export type SemanticToken =
  | SemanticWidth
  | SemanticHeight
  | SemanticDir
  | SemanticAlign
  | SemanticColor
  | SemanticGap
  | SemanticPadding;

/**
 * Valid border styles for Box tags
 */
export const BORDER_STYLES = {
  /** Single line: ┌─┐│└┘ */
  SINGLE: 'single',
  /** Double line: ╔═╗║╚╝ */
  DOUBLE: 'double',
  /** Rounded corners: ╭─╮│╰╯ */
  ROUND: 'round',
  /** No border */
  NONE: 'none',
} as const;

/** Border style type */
export type BorderStyle = (typeof BORDER_STYLES)[keyof typeof BORDER_STYLES];

/**
 * Border characters for each border style.
 * Centralized here to ensure consistency across all renderers.
 */
export const BORDER_CHARS = {
  single: {
    topLeft: '┌', topRight: '┐',
    bottomLeft: '└', bottomRight: '┘',
    horizontal: '─', vertical: '│',
  },
  double: {
    topLeft: '╔', topRight: '╗',
    bottomLeft: '╚', bottomRight: '╝',
    horizontal: '═', vertical: '║',
  },
  round: {
    topLeft: '╭', topRight: '╮',
    bottomLeft: '╰', bottomRight: '╯',
    horizontal: '─', vertical: '│',
  },
  classic: {
    topLeft: '+', topRight: '+',
    bottomLeft: '+', bottomRight: '+',
    horizontal: '-', vertical: '|',
  },
  none: {
    topLeft: '', topRight: '',
    bottomLeft: '', bottomRight: '',
    horizontal: '', vertical: '',
  },
} as const;

/**
 * ANSI color names supported in TML
 */
export const ANSI_COLORS = {
  BLACK: 'black',
  RED: 'red',
  GREEN: 'green',
  YELLOW: 'yellow',
  BLUE: 'blue',
  MAGENTA: 'magenta',
  CYAN: 'cyan',
  WHITE: 'white',
  GRAY: 'gray',
  GREY: 'grey',
  BRIGHT_RED: 'brightRed',
  BRIGHT_GREEN: 'brightGreen',
  BRIGHT_YELLOW: 'brightYellow',
  BRIGHT_BLUE: 'brightBlue',
  BRIGHT_MAGENTA: 'brightMagenta',
  BRIGHT_CYAN: 'brightCyan',
  BRIGHT_WHITE: 'brightWhite',
} as const;

/** ANSI color type */
export type AnsiColor = (typeof ANSI_COLORS)[keyof typeof ANSI_COLORS];

/**
 * ANSI escape code mapping for terminal colors.
 * Maps color names to their ANSI escape sequences.
 */
export const ANSI_ESCAPE_CODES: Record<string, string> = {
  black: '\u001b[30m',
  red: '\u001b[31m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  blue: '\u001b[34m',
  magenta: '\u001b[35m',
  cyan: '\u001b[36m',
  white: '\u001b[37m',
  gray: '\u001b[90m',
  grey: '\u001b[90m',
  brightRed: '\u001b[91m',
  brightGreen: '\u001b[92m',
  brightYellow: '\u001b[93m',
  brightBlue: '\u001b[94m',
  brightMagenta: '\u001b[95m',
  brightCyan: '\u001b[96m',
  brightWhite: '\u001b[97m',
};

/** ANSI reset escape code */
export const ANSI_RESET = '\u001b[0m';

// ==========================================
// 4. Perception Loop Constants
// ==========================================

/**
 * Snapshot markers for the perception loop.
 *
 * The perception loop injects the current terminal state into the Agent's
 * context using these delimiters. This enables "no action without perception" -
 * the Agent must see exactly what the user sees.
 */
export const PERCEPTION = {
  /** Snapshot opening marker */
  SNAPSHOT_OPEN: '[SNAPSHOT]',
  /** Snapshot closing marker */
  SNAPSHOT_CLOSE: '[/SNAPSHOT]',
  /** Maximum number of snapshots to keep in history */
  MAX_HISTORY_SNAPSHOTS: 5,
  /** Snapshot truncation indicator */
  TRUNCATION_MARKER: '...',
} as const;

// ==========================================
// 5. Action Type Constants
// ==========================================

/**
 * TML Agent action types
 */
export const ACTION_TYPES = {
  /** Render TML markup to terminal */
  RENDER_TML: 'RENDER_TML',
  /** Execute system command */
  EXEC_SYS: 'EXEC_SYS',
} as const;

/** Action type values */
export type ActionType = (typeof ACTION_TYPES)[keyof typeof ACTION_TYPES];

// ==========================================
// 6. System Mode Constants
// ==========================================

/**
 * System operating modes
 */
export const SYSTEM_MODES = {
  /** System initializing */
  BOOT: 'BOOT',
  /** Root mode - main OS interface */
  ROOT: 'ROOT',
  /** Application mode - running specific app */
  APP: 'APP',
  /** Interrupt mode - system halted */
  INTERRUPT: 'INTERRUPT',
} as const;

/** System mode type */
export type SystemMode = (typeof SYSTEM_MODES)[keyof typeof SYSTEM_MODES];

/**
 * Root mode views
 */
export const ROOT_VIEWS = {
  /** Application launcher */
  LAUNCHER: 'launcher',
  /** System dashboard */
  DASHBOARD: 'dashboard',
} as const;

/** Root view type */
export type RootView = (typeof ROOT_VIEWS)[keyof typeof ROOT_VIEWS];

// ==========================================
// 7. Reference Index Constants
// ==========================================

/**
 * Reference index formats for interactive elements.
 * These are auto-generated indices that allow users to reference UI elements.
 */
export const REF_FORMATS = {
  /** Numeric format: (1), (2), (3)... */
  NUMERIC: 'numeric',
  /** Alphabetic format: [A], [B], [C]... */
  ALPHABETIC: 'alphabetic',
  /** Symbolic format: {*}, {#}, {@}... */
  SYMBOLIC: 'symbolic',
} as const;

/** Reference format type */
export type RefFormat = (typeof REF_FORMATS)[keyof typeof REF_FORMATS];

/**
 * Reference index symbols
 */
export const REF_SYMBOLS = {
  /** Numeric wrapper */
  NUMERIC: ['(', ')'],
  /** Alphabetic wrapper */
  ALPHABETIC: ['[', ']'],
  /** Symbolic wrapper */
  SYMBOLIC: ['{', '}'],
} as const;

// ==========================================
// 8. Utility Functions
// ==========================================

/**
 * Check if pixel density exceeds the high-density threshold
 *
 * @param pixelDensity - Ratio of non-space chars (0.0 - 1.0)
 * @returns True if density > 80%
 */
export function isHighDensity(pixelDensity: number): boolean {
  return pixelDensity > METABOLISM.DENSITY_THRESHOLD;
}

// Re-export visual heat calculations from visual-heat service
// These are the canonical implementations
export { calculateVisualHeat, calculatePixelDensity } from '@/services/session/visual-heat';

/**
 * Validate that dimensions fit within terminal bounds
 *
 * @param width - Requested width
 * @param height - Requested height
 * @returns Validation result
 */
export function validateDimensions(
  width: number,
  height: number
): { valid: boolean; clippedWidth: number; clippedHeight: number } {
  const clippedWidth = Math.min(width, TERMINAL.WIDTH);
  const clippedHeight = Math.min(height, TERMINAL.HEIGHT);
  return {
    valid: width <= TERMINAL.WIDTH && height <= TERMINAL.HEIGHT,
    clippedWidth,
    clippedHeight,
  };
}
