/**
 * TML Protocol Types and Utilities
 *
 * Type definitions and runtime guards for the Terminal Markup Language (TML).
 */

import { z } from 'zod';

// ==========================================      
// TML State Types
// ==========================================      

/**
 * Visual heat calculation result
 */
export interface IVisualHeat {
  tokenCost: number;
  densityCost: number;
  totalCost: number;
  pixelDensity: number;
  isHighDensity: boolean;
}

/**
 * Metabolic impact data from TML rendering        
 * Contains energy costs and heat metrics calculated during rendering
 */
export interface IMetabolicImpact {
  /** Visual heat score (0 - 100) */
  visualHeat: number;
  /** Energy cost based on token count and pixel density */
  energyCost: number;
  /** Token count that contributed to energy calculation */
  tokenCount: number;
  /** Pixel density ratio (0.0 - 1.0) */
  pixelDensity: number;
  /** Whether density exceeds high-density threshold */
  isHighDensity: boolean;
  /** Heat penalty applied if high density (0 if not) */
  densityHeatPenalty: number;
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

export interface TMLPerceptionSnapshot {
  snapshot: string;
  timestamp: number;
  turn: number;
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
// TML Tag Types
// ==========================================      

export type TMLTag = 'Box' | 'Stack' | 'Ref' | 'Color' | 'Effect' | 'Text' | 'List' | 'Input';        

export interface ITMLBoxAttrs {
  border?: 'single' | 'double' | 'none';
  title?: string;
  width?: string | number;
  height?: string | number;
  color?: string;
  id?: string;
}

export interface ITMLStackAttrs {
  dir?: 'row' | 'col';
}

export interface ITMLRefAttrs {
  id: string;
}

export interface ITMLTextAttrs {
  color?: string;
  bold?: string;
  wrap?: 'wrap' | 'truncate' | 'truncate-end';     
}

export interface ITMLListAttrs {
  title?: string;
  selectedIndex?: string;
}

export interface ITMLInputAttrs {
  placeholder?: string;
  value?: string;
  type?: 'text' | 'password' | 'number';
  label?: string;
}

// ==========================================      
// TML AST Types
// ==========================================      

export interface ITMLParseResult {
  nodes: ITMLNode[];
  errors: string[];
}

export type ITMLNode =
  | { type: 'text'; content: string }
  | { type: 'tag'; name: TMLTag; attributes: Record<string, string>; children: ITMLNode[] };

// ==========================================      
// ANSI Frame Types
// ==========================================      

export type ANSIFrameType =
  | 'snapshot'
  | 'delta'
  | 'complete'
  | 'tml_partial'
  | 'thinking'
  | 'error'
  | 'final';

export interface ANSIFrame {
  type: ANSIFrameType;
  ansi?: string;
  content?: string;
  timestamp: number;
  metadata?: {
    pixelDensity?: number;
    visualHeat?: number;
    activeRefs?: string[];
    styleHeat?: number;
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
// Constants
// ==========================================      

export const TML_PROMPT_MINIMAL = `You are an AI operating within a 30x20 character terminal.
Use TML (Terminal Markup Language) to render UI:   
- <Box border="single">...</Box>: Bordered container
- <Stack dir="row|col">...</Stack>: Row/column layout
- <Text>...</Text>: Text content

Constraints:
- Terminal is exactly 30 columns x 20 rows
- Be concise - every character counts
- Avoid clipping by keeping content within bounds`;

// ==========================================
// Cross-layer Type Re-exports
// ==========================================
// These types originate in the TML layer but are consumed by kernel.
// Re-exporting through protocol keeps the dependency direction clean:
// protocol → tml → kernel (kernel imports from protocol, not tml directly)

export type { RefRegistry } from '../tml/ref-registry';
export type { StyleUsage } from '../tml/style-tracker';
