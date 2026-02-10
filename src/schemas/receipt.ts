/**
 * AIOS Receipt Types
 *
 * Structured receipt data for type-safe receipt handling.
 * Extracted from core.ts for finer-grained module boundaries.
 */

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

/** Backward-compatible alias */
export type Receipt = StructuredReceipt;
