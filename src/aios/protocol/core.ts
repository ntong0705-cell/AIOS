/**
 * AIOS Core Protocol Definitions
 * This file defines the "Shape" of the system.
 */

// ==========================================
// 1. Virtual DOM (The UI Contract) - @deprecated In favor of TML (src/aios/protocol/tml.ts)
// ==========================================

/** @deprecated Use TML tags instead */
export type UIComponentType = 'box' | 'text' | 'list' | 'input';

/** @deprecated Use ITMLNode instead */
export interface IVirtualNode {
    id?: string; // Semantic ID (e.g., "submit-btn")
    type: UIComponentType;
    props: Record<string, any>;
    children?: IVirtualNode[];
    // Layout & Semantics
    flexWeight?: number; // Relative weight for 30x20 grid layout
    semanticRole?: string; // Role-based context (e.g., "status", "nav", "alert")
}

/** @deprecated Use TML tags instead */
export interface IBox extends IVirtualNode {
    type: 'box';
    props: {
        flexDirection?: 'row' | 'column';
        padding?: number;
        margin?: number;
        borderStyle?: 'single' | 'double' | 'round' | 'classic' | 'none';
        borderColor?: string;
        title?: string;
        width?: number | string;
        height?: number | string;
        compact?: boolean; // If true, minimizes spacing for 30x20 mode
        _refIndex?: string; // Auto-generated ref index (e.g., "(1)" or "[A]")
    };
}

/** @deprecated Use TML tags instead */
export interface IText extends IVirtualNode {
    type: 'text';
    props: {
        content: string;
        color?: string;
        bold?: boolean;
        wrap?: 'wrap' | 'truncate' | 'truncate-end';
        animation?: 'typewriter' | 'blink' | 'glitch'; // Immersive feedback
        _refIndex?: string; // Auto-generated ref index (e.g., "(1)" or "[A]")
    };
}

/** @deprecated Use TML tags instead */
export interface IList extends IVirtualNode {
    type: 'list';
    props: {
        items: Array<{ id: string; label: string; metadata?: Record<string, any> }>;
        selectedIndex?: number;
        title?: string;
        columns?: 1 | 2; // Support for 2-column mode in small screens
        _refIndex?: string; // Auto-generated ref index (e.g., "(1)" or "[A]")
    };
}

/** @deprecated Use TML tags instead */
export interface IInput extends IVirtualNode {
    type: 'input';
    props: {
        placeholder?: string;
        value?: string;
        label?: string;
        type?: 'text' | 'password' | 'number';
        focused?: boolean;
        _refIndex?: string; // Auto-generated ref index (e.g., "(1)" or "[A]")
    };
}

// Root state object
/** @deprecated Use ITMLState instead */
export interface IUIState {
    root: IVirtualNode;
    focusedId?: string;
    theme?: 'dark' | 'light';
    lastUpdated: number;
}

// ==========================================
// 2. Kernel Interfaces (The Brain Contract)
// ==========================================

export type SystemMode =
    | { type: 'BOOT'; debug?: boolean }
    | { type: 'ROOT'; view: 'launcher' | 'dashboard'; debug?: boolean }
    | { type: 'APP'; appId: string; appState: any; debug?: boolean }
    | { type: 'INTERRUPT'; priority: number; message: string; origin: string; debug?: boolean };

export interface ISession {
    id: string;
    mode: SystemMode;
    metabolism: {
        energy: number; // 0-100, Token budget / metabolism
        heat: number;   // Reasoning density
        load: number;   // Context/VDOM complexity
    };
    ui: IUIState;
    history: any[]; // Chat history
    context: Record<string, any>; // Arbitrary memory
    turnCount: number; // Number of conversation turns
}

export interface IAgentAction {
    type: 'UPDATE_UI' | 'EXEC_SYS' | 'NAVIGATE';
    payload: any;
}

// ==========================================
// 3. Renderer Interfaces (The View Contract)
// ==========================================

export interface IRenderer {
    /**
     * Transforms a Virtual DOM state into a visual string snapshot.
     */
    render(state: IUIState): string;

    /**
     * Returns the physical dimensions of the virtual screen.
     */
    getDimensions(): { width: number; height: number };
}

// ==========================================
// 4. Diagnostic System Types
// ==========================================

export type SystemLogEventType =
    | 'TML_CLIP'
    | 'TML_PARSE_ERR'
    | 'TML_FLUSH'
    | 'VFS_DENIED'
    | 'METABOLIC_SPIKE'
    | 'CONTEXT_CRITICAL'       // Window pressure > 80%
    | 'HIGH_REASONING_DENSITY' // Density > 3.0
    | 'HIGH_TAG_ENTROPY';      // Entropy > 0.5

export interface SystemLogEvent {
    id: string;
    type: SystemLogEventType;
    timestamp: number;
    severity: 'INFO' | 'WARN' | 'ERROR';
    message: string;
    metadata?: {
        x?: number;
        y?: number;
        char?: string;
        tagName?: string;
        path?: string;
        operation?: string;
        heatDelta?: number;
        previousHeat?: number;
        currentHeat?: number;
        // Neural Trace ID fields (ANDT Protocol)
        traceId?: string;           // e.g., "turn-42-step-2"
        causality?: string;         // e.g., "ToolCall:UPDATE_UI -> TML_CLIP at (28,0)"
        impact?: string;            // e.g., "Partial visibility of status-bar"
        stepType?: 'analyze' | 'generate' | 'render' | 'vfs';
        // Context audit fields
        metric?: string;
        value?: number;
        threshold?: number;
        turnId?: number;
        // TML layout fields
        component?: string;
        dimension?: 'width' | 'height';
        requested?: number;
        available?: number;
        overflow?: number;
        id?: string;
        // TML parser fields
        commentLength?: number;
    };
}

export interface TelemetryMetrics {
    executionEntropy: {
        tagCount: number;
        asciiCount: number;
        ratio: number;
    };
    pixelDensityHistory: number[];
    latencyTrace: {
        tokenInTime: number;
        ansiOutTime: number;
        latencyMs: number;
    } | null;
}

export interface SystemLogSnapshot {
    events: SystemLogEvent[];
    totalEvents: number;
    eventCounts: Record<SystemLogEventType, number>;
}

// ==========================================
// 5. ANDT Protocol Types
// ==========================================

/**
 * Structured receipt data for type-safe receipt handling.
 * This is the new format for receipts that contains structured data
 * instead of Markdown-wrapped content.
 */
export interface StructuredReceipt {
    /** Unique identifier for the mail this receipt is for */
    mailId: string;
    /** Session ID associated with this receipt */
    sessionId: string;
    /** Whether the processing was successful */
    success: boolean;
    /** Structured data payload - the primary way to return data */
    data?: any;
    /** Legacy content field for backward compatibility */
    content?: string;
    /** Visual snapshot/rendering of the output */
    snapshot?: string;
    /** Error message if processing failed */
    error?: string;
    /** Processing status */
    status?: 'processing' | 'completed' | 'failed';
    /** Timestamp when the receipt was generated */
    timestamp: number;
}

/**
 * Type guard to check if a receipt is in the new structured format.
 */
export function isStructuredReceipt(receipt: unknown): receipt is StructuredReceipt {
    if (!receipt || typeof receipt !== 'object') return false;
    const r = receipt as Record<string, unknown>;
    return (
        typeof r.mailId === 'string' &&
        typeof r.sessionId === 'string' &&
        typeof r.success === 'boolean' &&
        typeof r.timestamp === 'number' &&
        ('data' in r || 'content' in r) // Must have either data (new) or content (legacy)
    );
}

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
 * Trace context for causality tracking.
 */
export interface ITraceContext {
    traceId: string;
    turnCount: number;
    stepId: string;
    child(substep: string): ITraceContext;
}
