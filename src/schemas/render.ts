/**
 * AIOS Render Types
 *
 * Rendering-related type definitions.
 * Extracted from core.ts for finer-grained module boundaries.
 */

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
