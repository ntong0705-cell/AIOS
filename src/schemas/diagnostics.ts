/**
 * AIOS Diagnostic System Types
 *
 * System logging, telemetry, and diagnostic snapshot types.
 * Extracted from core.ts for finer-grained module boundaries.
 */

// ==========================================
// Diagnostic System Types
// ==========================================

export type SystemLogEventType =
    | 'TML_CLIP'
    | 'TML_PARSE_ERR'
    | 'TML_FLUSH'
    | 'VFS_DENIED'
    | 'METABOLIC_SPIKE'
    | 'METABOLIC_WARNING'      // Energy critically low
    | 'CONTEXT_CRITICAL'       // Window pressure > 80%
    | 'HIGH_REASONING_DENSITY' // Density > 3.0
    | 'HIGH_TAG_ENTROPY'       // Entropy > 0.5
    | 'SEMANTIC_PREFILTER_REPAIR'
    | 'SEMANTIC_PREFILTER_WARN';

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
        // Metabolic fields
        energy?: number;
        bmrDeduction?: number;
        // Semantic prefilter fields
        issueKey?: string;
        sample?: string;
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
