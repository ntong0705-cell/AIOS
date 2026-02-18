/**
 * TML Protocol Types and Utilities
 *
 * Type definitions and runtime guards for the Terminal Markup Language (TML).
 */

import type {
  SemanticWidth,
  SemanticHeight,
  SemanticDir,
  SemanticAlign,
  SemanticColor,
  SemanticGap,
  SemanticPadding,
  SemanticToken,
  TMLTagName,
} from './constants';

// ==========================================
// Metabolism Types (re-exported from metabolism.ts)
// ==========================================

export type { IVisualHeat, IMetabolicImpact } from './metabolism';

// ==========================================
// PA-TML Semantic Token Resolution
// ==========================================

/**
 * Resolved semantic token values after parsing.
 * These are the runtime values used by the layout engine.
 */
export interface ResolvedSemanticTokens {
  /** Resolved width constraint */
  width: 'full' | 'hug' | 'auto' | number;
  /** Resolved height constraint */
  height: 'full' | 'hug' | 'auto' | number;
  /** Flex direction */
  dir: 'row' | 'col';
  /** Main axis alignment */
  align: 'start' | 'center' | 'end';
  /** Semantic color index (1-5) */
  color: 1 | 2 | 3 | 4 | 5;
  /** Gap size in cells (0-3) */
  gap: 0 | 1 | 2 | 3;
  /** Padding size in cells (0-3) */
  padding: 0 | 1 | 2 | 3;
}

/**
 * Layout constraints for a node.
 * Defines how the node sizes itself within its parent.
 */
export interface LayoutConstraints {
  /** Width constraint - can be semantic token, numeric, or undefined */
  width?: SemanticWidth | number;
  /** Height constraint - can be semantic token, numeric, or undefined */
  height?: SemanticHeight | number;
  /** Minimum width in cells */
  minWidth?: number;
  /** Minimum height in cells */
  minHeight?: number;
  /** Maximum width in cells */
  maxWidth?: number;
  /** Maximum height in cells */
  maxHeight?: number;
}

/**
 * Child layout configuration.
 * Defines how children are arranged within a container.
 */
export interface ChildLayout {
  /** Flex direction */
  dir?: SemanticDir;
  /** Main axis alignment */
  align?: SemanticAlign;
  /** Gap between children */
  gap?: SemanticGap | number;
  /** Padding inside container */
  padding?: SemanticPadding | number;
  /** Whether to wrap children */
  wrap?: boolean;
}

/**
 * SystemFrame - Standardized structured output for AIOS Kernel.
 * This object is streamed from the LLM and processed in real-time.
 */
export interface SystemFrame {
  thought?: string;    // Chain of thought / reasoning
  chat?: string;       // User-facing dialogue
  ui?: string;         // TML markup code
  metadata?: {         // Physical metrics and usage
    usage?: {
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
      prompt_tokens_details?: {
        cached_tokens?: number;
      };
    };
    pixelDensity?: number;
    visualHeat?: number;
    energyCost?: number;
  };
  action?: {           // System level actions/tool calls
    type: string;
    params: any;
  };
}

/**
 * TML-based state container
 */
export interface ITMLState {
  type: 'tml';
  content: string;
  snapshot: string;
  ansi: string;
  metadata: {
    pixelDensity: number;
    visualHeat: number;
    lastUpdated: number;
    traceId?: string;
  };
}

// ==========================================
// TML Message Types
// ==========================================

export type TMLMessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface TMLMessage {
  id?: string;
  role: TMLMessageRole;
  content: string;
  timestamp?: number;
  snapshot?: string;
}

// ==========================================
// TML Action Types
// ==========================================

export interface IRenderTMLAction {
  type: 'RENDER_TML';
  payload: {
    tml: string;
  };
}

export interface IExecSysAction {
  type: 'EXEC_SYS';
  payload: {
    command: string;
    args?: unknown[];
  };
}

export type TMLAgentAction = IRenderTMLAction | IExecSysAction;

// ==========================================
// PA-TML Atomic Node Types
// ==========================================

/**
 * PA-TML (Physical-Atomic TML) Node Types
 *
 * The 3-primitive atomic system:
 * - Box: Container with layout and styling
 * - Text: Leaf text content
 * - Slot: Dynamic content injection point
 */
export type TMLNodeType = 'Box' | 'Text' | 'Slot';

/**
 * Base interface for all TML nodes
 */
export interface ITMLNodeBase {
  /** Node type */
  type: TMLNodeType;
  /** Unique identifier for the node */
  id?: string;
  /** Semantic color token */
  color?: SemanticColor;
  /** Additional CSS-like classes (for future extensibility) */
  className?: string;
}

/**
 * Box node - Container primitive
 *
 * Boxes are the only layout primitive. They can contain other nodes
 * and define how children are arranged via layout constraints.
 */
export interface ITMLBoxNode extends ITMLNodeBase {
  type: 'Box';
  /** Layout constraints for this box */
  layout: LayoutConstraints & ChildLayout;
  /** Border style - undefined means no border */
  border?: 'single' | 'double' | 'round' | 'none';
  /** Child nodes */
  children: ITMLNode[];
  /** Slot name for dynamic injection */
  slot?: string;
}

/**
 * Text node - Leaf primitive
 *
 * Text nodes are leaf nodes that contain string content.
 * They cannot have children.
 */
export interface ITMLTextNode extends ITMLNodeBase {
  type: 'Text';
  /** Text content */
  content: string;
  /** Whether text should be bold */
  bold?: boolean;
  /** Whether text should be dimmed */
  dim?: boolean;
  /** Whether text should be underlined */
  underline?: boolean;
  /** Whether text should be italic */
  italic?: boolean;
}

/**
 * Slot node - Dynamic injection primitive
 *
 * Slots are placeholders for content that will be injected
 * at render time. They enable dynamic UI composition.
 */
export interface ITMLSlotNode extends ITMLNodeBase {
  type: 'Slot';
  /** Name of the slot to inject */
  name: string;
  /** Fallback content if slot is not filled */
  fallback?: ITMLNode;
}

/**
 * Union type for all TML nodes
 */
export type ITMLNode = ITMLBoxNode | ITMLTextNode | ITMLSlotNode;

/**
 * TML Document - Root structure
 */
export interface ITMLDocument {
  /** Root node of the document */
  root: ITMLNode;
  /** Document metadata */
  metadata?: {
    /** Title of the document */
    title?: string;
    /** Version of TML used */
    version?: string;
    /** Timestamp of creation */
    createdAt?: number;
  };
}

// ==========================================
// Legacy ITMLNode (for backward compatibility)
// ==========================================

/**
 * @deprecated Use the new atomic ITMLNode types (ITMLBoxNode, ITMLTextNode, ITMLSlotNode)
 * This interface is kept for backward compatibility during migration.
 */
export interface ITMLNodeLegacy {
  /** Tag name */
  tag: TMLTagName | string;
  /** Node attributes */
  attrs: Record<string, string | number | boolean | undefined>;
  /** Child nodes or text content */
  children: (ITMLNodeLegacy | string)[];
  /** Unique identifier for the node */
  id?: string;
}

// ==========================================
// ANSI Frame Types
// ==========================================

/**
 * Dry-run simulation report for TML validation.
 * Returned by EXEC_SYS(debug, dry_run, tml_string).
 */
export interface DryRunReport {
  /** Whether the TML would render without clipping */
  valid: boolean;
  /** Detected clip points during simulation */
  clipPoints: Array<{
    location: string;
    type: string;
    message: string;
    severity: 'ERROR' | 'WARN';
  }>;
  /** Estimated metrics */
  metrics: {
    estimatedTokenCost: number;
    visualHeat: number;
    pixelDensity: number;
    wouldBeWrites: number;
  };
  /** Human-readable summary */
  summary: string;
}

/**
 * ANSI Frame for terminal output
 */
export interface ANSIFrame {
  type: 'snapshot' | 'delta' | 'complete' | 'tml_partial' | 'thinking' | 'error' | 'final';
  ansi?: string;
  content?: string;
  timestamp: number;
  metadata?: {
    pixelDensity?: number;
    visualHeat?: number;
    activeRefs?: string[];
    styleHeat?: number;
    reasoning?: string;
    contextPool?: {
      requestMessages: Array<{
        role: string;
        content: unknown;
      }>;
      responseRaw: string;
      responseFrame?: {
        thought?: string;
        chat?: string;
        ui?: string;
        action?: Record<string, unknown>;
      };
    };
    usage?: {
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
      prompt_tokens_details?: {
        cached_tokens?: number;
      };
    };
  };
}

// ==========================================
// Runtime Type Guards
// ==========================================

export function isTMLState(obj: unknown): obj is ITMLState {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    (obj as ITMLState).type === 'tml' &&
    typeof (obj as ITMLState).content === 'string' &&
    typeof (obj as ITMLState).snapshot === 'string'
  );
}

export function isTMLAction(obj: unknown): obj is TMLAgentAction {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    typeof (obj as TMLAgentAction).type === 'string' &&
    ['RENDER_TML', 'EXEC_SYS'].includes((obj as TMLAgentAction).type)
  );
}

// ==========================================
// PA-TML Node Type Guards
// ==========================================

/**
 * Check if a node is a Box node
 */
export function isBoxNode(node: ITMLNode): node is ITMLBoxNode {
  return node.type === 'Box';
}

/**
 * Check if a node is a Text node
 */
export function isTextNode(node: ITMLNode): node is ITMLTextNode {
  return node.type === 'Text';
}

/**
 * Check if a node is a Slot node
 */
export function isSlotNode(node: ITMLNode): node is ITMLSlotNode {
  return node.type === 'Slot';
}

/**
 * Check if a node is a leaf node (cannot have children)
 */
export function isLeafNode(node: ITMLNode): node is ITMLTextNode | ITMLSlotNode {
  return node.type === 'Text' || node.type === 'Slot';
}

// ==========================================
// Semantic Token Resolution
// ==========================================

/**
 * Resolve a semantic width token to its runtime value
 */
export function resolveWidthToken(token: SemanticWidth | number | undefined): ResolvedSemanticTokens['width'] {
  if (typeof token === 'number') return token;
  switch (token) {
    case 'w-f': return 'full';
    case 'w-h': return 'hug';
    case 'w-a': return 'auto';
    default: return 'auto';
  }
}

/**
 * Resolve a semantic height token to its runtime value
 */
export function resolveHeightToken(token: SemanticHeight | number | undefined): ResolvedSemanticTokens['height'] {
  if (typeof token === 'number') return token;
  switch (token) {
    case 'h-f': return 'full';
    case 'h-h': return 'hug';
    case 'h-a': return 'auto';
    default: return 'auto';
  }
}

/**
 * Resolve a semantic direction token to its runtime value
 */
export function resolveDirToken(token: SemanticDir | undefined): ResolvedSemanticTokens['dir'] {
  switch (token) {
    case 'dir-r': return 'row';
    case 'dir-c': return 'col';
    default: return 'col';
  }
}

/**
 * Resolve a semantic alignment token to its runtime value
 */
export function resolveAlignToken(token: SemanticAlign | undefined): ResolvedSemanticTokens['align'] {
  switch (token) {
    case 'align-s': return 'start';
    case 'align-c': return 'center';
    case 'align-e': return 'end';
    default: return 'start';
  }
}

/**
 * Resolve a semantic color token to its numeric index
 */
export function resolveColorToken(token: SemanticColor | undefined): ResolvedSemanticTokens['color'] {
  switch (token) {
    case 'c-1': return 1;
    case 'c-2': return 2;
    case 'c-3': return 3;
    case 'c-4': return 4;
    case 'c-5': return 5;
    default: return 1;
  }
}

/**
 * Resolve a semantic gap token to its numeric value
 */
export function resolveGapToken(token: SemanticGap | number | undefined): ResolvedSemanticTokens['gap'] {
  if (typeof token === 'number') return Math.max(0, Math.min(3, token)) as ResolvedSemanticTokens['gap'];
  switch (token) {
    case 'gap-0': return 0;
    case 'gap-1': return 1;
    case 'gap-2': return 2;
    case 'gap-3': return 3;
    default: return 0;
  }
}

/**
 * Resolve a semantic padding token to its numeric value
 */
export function resolvePaddingToken(token: SemanticPadding | number | undefined): ResolvedSemanticTokens['padding'] {
  if (typeof token === 'number') return Math.max(0, Math.min(3, token)) as ResolvedSemanticTokens['padding'];
  switch (token) {
    case 'p-0': return 0;
    case 'p-1': return 1;
    case 'p-2': return 2;
    case 'p-3': return 3;
    default: return 0;
  }
}

/**
 * Resolve all semantic tokens in a layout configuration
 */
export function resolveSemanticTokens(
  layout: LayoutConstraints & Partial<ChildLayout>,
  colorToken?: SemanticColor
): ResolvedSemanticTokens {
  return {
    width: resolveWidthToken(layout.width),
    height: resolveHeightToken(layout.height),
    dir: resolveDirToken(layout.dir),
    align: resolveAlignToken(layout.align),
    color: resolveColorToken(colorToken),
    gap: resolveGapToken(layout.gap),
    padding: resolvePaddingToken(layout.padding),
  };
}

// ==========================================
// Constants
// ==========================================

export const TML_PROMPT_MINIMAL = `You are an AI operating within an 80x40 character terminal.
Use PA-TML (Physical-Atomic Terminal Markup Language) to render UI.

PA-TML uses 3 atomic primitives:
- <Box>...</Box>: Container with layout and optional border
- <Text>...</Text>: Text content
- <Slot name="..." />: Dynamic content injection

Layout attributes (use semantic tokens):
- width: w-f (full), w-h (hug), w-a (auto) or number
- height: h-f (full), h-h (hug), h-a (auto) or number
- dir: dir-r (row), dir-c (column)
- align: align-s (start), align-c (center), align-e (end)
- gap: gap-0..gap-3 (0-3 cells)
- padding: p-0..p-3 (0-3 cells)
- color: c-1 (primary), c-2 (success), c-3 (warning), c-4 (error), c-5 (muted)
- border: "single", "double", "round", "none"

Example:
<Box width="w-f" height="h-f" dir="dir-c" padding="p-1" border="single">
  <Text color="c-1">Hello World</Text>
  <Box dir="dir-r" gap="gap-1">
    <Text>Item 1</Text>
    <Text>Item 2</Text>
  </Box>
</Box>

Constraints:
- Terminal is exactly 80 columns x 40 rows
- Be concise - every character counts
- Avoid clipping by keeping content within bounds`;
