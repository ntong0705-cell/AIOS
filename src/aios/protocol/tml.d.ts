/**
 * TML (Terminal Markup Language) Protocol Definitions
 *
 * This file defines the type system for TML - a symbolic DSL for generating
 * structured ASCII content within a 30x20 terminal constraint.
 *
 * TML replaces the previous VDOM-based IUIState with a text-based markup approach
 * that provides "structural rails" for Agent-generated terminal content.
 */

// ==========================================
// 1. Physical Constraints
// ==========================================

/**
 * Terminal physical dimensions - immutable boundaries
 * These constraints are enforced by the system and must not be violated.
 */
export declare const TERMINAL: {
  /** Terminal width in characters (columns) */
  readonly WIDTH: 30;
  /** Terminal height in characters (rows) */
  readonly HEIGHT: 20;
  /** Total number of cells (WIDTH × HEIGHT) */
  readonly CELLS: 600;
};

/** Terminal dimensions type */
export type TerminalDimensions = {
  width: typeof TERMINAL.WIDTH;
  height: typeof TERMINAL.HEIGHT;
  cells: typeof TERMINAL.CELLS;
};

// ==========================================
// 2. Metabolism Configuration
// ==========================================

/**
 * Metabolism constants for visual heat calculation.
 * Energy consumption is tied to "Visual Heat" - the density of rendered content.
 */
export declare const METABOLISM: {
  /** Energy cost per token generated (0.1 per token) */
  readonly TOKEN_WEIGHT: 0.1;
  /** Energy cost per pixel density unit (0.05 per %) */
  readonly PIXEL_WEIGHT: 0.05;
  /** Density threshold for high-heat warning (>80% triggers penalty) */
  readonly DENSITY_THRESHOLD: 0.8;
  /** Maximum energy capacity */
  readonly MAX_ENERGY: 100;
  /** Maximum heat capacity */
  readonly MAX_HEAT: 100;
};

/** Metabolism configuration type */
export type MetabolismConfig = {
  tokenWeight: typeof METABOLISM.TOKEN_WEIGHT;
  pixelWeight: typeof METABOLISM.PIXEL_WEIGHT;
  densityThreshold: typeof METABOLISM.DENSITY_THRESHOLD;
  maxEnergy: typeof METABOLISM.MAX_ENERGY;
  maxHeat: typeof METABOLISM.MAX_HEAT;
};

/**
 * Visual heat calculation result
 */
export interface IVisualHeat {
  /** Base cost from token generation */
  tokenCost: number;
  /** Cost from pixel density (non-space characters) */
  densityCost: number;
  /** Total energy consumption this turn */
  totalCost: number;
  /** Current pixel density ratio (0.0 - 1.0) */
  pixelDensity: number;
  /** Whether density exceeds threshold (>0.8) */
  isHighDensity: boolean;
}

// ==========================================
// 3. TML State (VDOM Replacement)
// ==========================================

/**
 * TML State - replaces the previous IUIState
 *
 * Instead of a nested VDOM tree, TML uses a markup string that is parsed
 * into a 30x20 ASCII snapshot. This provides better streaming support and
 * more intuitive spatial constraints.
 */
export interface ITMLState {
  /** State type discriminator */
  type: 'tml';
  /** Original TML markup string (what the Agent generates) */
  content: string;
  /** Clean 30x20 ASCII snapshot (for display and context injection) */
  snapshot: string;
  /** ANSI-rendered version with colors and styling */
  ansi: string;
  /** Metadata about the rendered state */
  metadata: {
    /** Pixel density ratio (0.0 - 1.0) */
    pixelDensity: number;
    /** Visual heat score (0 - 100) */
    visualHeat: number;
    /** Unix timestamp of last update */
    lastUpdated: number;
  };
}

// ==========================================
// 4. TML Message Types
// ==========================================

/**
 * Role types for TML messages
 */
export type TMLMessageRole = 'system' | 'user' | 'assistant' | 'tool';

/**
 * TML Message - conversation history entry
 */
export interface TMLMessage {
  /** Message sender role */
  role: TMLMessageRole;
  /** Message content (TML markup or plain text) */
  content: string;
  /** Optional 30x20 ASCII snapshot at time of message */
  snapshot?: string;
  /** Unix timestamp */
  timestamp: number;
}

/**
 * Perception loop snapshot wrapper
 * Injected into Agent context to enable "see what the user sees"
 */
export interface TMLPerceptionSnapshot {
  /** Snapshot marker - delimits perception block */
  marker: '[SNAPSHOT]' | '[/SNAPSHOT]';
  /** The 30x20 ASCII grid content */
  content: string;
  /** Metadata about the snapshot */
  meta: {
    turn: number;
    timestamp: number;
    density: number;
  };
}

// ==========================================
// 5. TML Agent Actions
// ==========================================

/**
 * Render TML action - update the terminal display
 */
export interface IRenderTMLAction {
  type: 'RENDER_TML';
  payload: {
    /** TML markup string to render */
    tml: string;
  };
}

/**
 * Execute system command action
 */
export interface IExecSysAction {
  type: 'EXEC_SYS';
  payload: {
    /** Command name */
    command: string;
    /** Command arguments */
    args: string[];
  };
}

/**
 * Union type of all TML agent actions
 * Simplified from previous VDOM-based actions
 */
export type TMLAgentAction = IRenderTMLAction | IExecSysAction;

// ==========================================
// 6. TML Tag Types (TypeScript Discriminators)
// ==========================================

/**
 * TML Tag names
 */
export type TMLTag = 'Box' | 'Stack' | 'Ref' | 'Text' | 'List' | 'Input' | 'Color' | 'Effect';

/**
 * Box tag attributes
 */
export interface ITMLBoxAttrs {
  /** Box title (displayed on border) */
  title?: string;
  /** Fixed width in characters */
  width?: number;
  /** Fixed height in characters */
  height?: number;
  /** Border style */
  border?: 'single' | 'double' | 'round' | 'none';
  /** Border color (ANSI color name) */
  color?: string;
}

/**
 * Stack tag attributes
 */
export interface ITMLStackAttrs {
  /** Layout direction */
  dir: 'row' | 'col';
  /** Gap between children */
  gap?: number;
}

/**
 * Ref tag attributes
 */
export interface ITMLRefAttrs {
  /** Reference ID (e.g., "@1", "[A]", "(menu)") */
  id: string;
  /** Whether this ref is selectable */
  selectable?: boolean;
}

/**
 * Text tag attributes
 */
export interface ITMLTextAttrs {
  /** Text color */
  color?: string;
  /** Bold text */
  bold?: boolean;
  /** Text wrapping behavior */
  wrap?: 'wrap' | 'truncate' | 'truncate-end';
}

/**
 * List tag attributes
 */
export interface ITMLListAttrs {
  /** Selected index */
  selected?: number;
  /** Number of columns */
  cols?: 1 | 2;
}

/**
 * Input tag attributes
 */
export interface ITMLInputAttrs {
  /** Input type */
  type?: 'text' | 'password' | 'number';
  /** Placeholder text */
  placeholder?: string;
  /** Current value */
  value?: string;
  /** Whether focused */
  focused?: boolean;
}

// ==========================================
// 7. TML Parsing Types
// ==========================================

/**
 * TML Parse result
 */
export interface ITMLParseResult {
  /** Whether parsing succeeded */
  success: boolean;
  /** Parsed nodes (if successful) */
  nodes?: ITMLNode[];
  /** Error message (if failed) */
  error?: string;
  /** Warnings during parsing */
  warnings: string[];
}

/**
 * TML AST Node
 */
export interface ITMLNode {
  /** Node type */
  type: TMLTag | 'text';
  /** Tag attributes */
  attrs: Record<string, string | number | boolean>;
  /** Child nodes */
  children: ITMLNode[];
  /** Text content (for text nodes) */
  content?: string;
  /** Source position for error reporting */
  position?: {
    line: number;
    column: number;
  };
}

// ==========================================
// 8. ANSI Frame Types (for Streaming)
// ==========================================

/**
 * Frame type for TML streaming output
 */
export type ANSIFrameType = 'thinking' | 'tml_partial' | 'final' | 'error';

/**
 * Frame containing ANSI output for TML streaming.
 * Used by TMLBridge to stream rendered terminal content.
 */
export interface ANSIFrame {
  /** ANSI string representation of the frame */
  ansi: string;
  /** Timestamp when frame was generated */
  timestamp: number;
  /** Frame type */
  type: ANSIFrameType;
  /** Optional metadata for final frames */
  metadata?: {
    pixelDensity?: number;
    visualHeat?: number;
    activeRefs?: string[];      // NEW: List of active ref IDs
    styleHeat?: number;         // NEW: Heat from bright colors/effects
  };
}

// ==========================================
// 9. Style Usage Types (for Heat Calculation)
// ==========================================

/**
 * Style usage statistics for heat calculation
 */
export interface StyleUsage {
  /** Number of cells using bright colors */
  brightColors: number;
  /** Number of cells using animation effects */
  effects: number;
  /** Total cells counted */
  totalCells: number;
}

// ==========================================
// 10. Legacy Compatibility
// ==========================================

/**
 * Type guard to check if state is TML state
 */
export declare function isTMLState(state: unknown): state is ITMLState;

/**
 * Type guard for TML agent actions
 */
export declare function isTMLAction(action: unknown): action is TMLAgentAction;
