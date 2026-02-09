/**
 * Custom error types for AIOS Agent Bridge SDK
 */

/**
 * Base error class for AIOS Agent Bridge errors
 */
export class AIOSAgentError extends Error {
    constructor(
        message: string,
        public readonly code: string,
        public readonly cause?: Error
    ) {
        super(message);
        this.name = 'AIOSAgentError';
        Object.setPrototypeOf(this, AIOSAgentError.prototype);
    }
}

/**
 * Error thrown when a timeout occurs waiting for a receipt
 */
export class AIOSAgentTimeoutError extends AIOSAgentError {
    constructor(
        message: string,
        public readonly mailId: string,
        public readonly timeoutMs: number
    ) {
        super(message, 'TIMEOUT');
        this.name = 'AIOSAgentTimeoutError';
        Object.setPrototypeOf(this, AIOSAgentTimeoutError.prototype);
    }
}

/**
 * Error thrown when there's a network-related issue
 */
export class AIOSAgentNetworkError extends AIOSAgentError {
    constructor(
        message: string,
        public readonly originalError?: Error
    ) {
        super(message, 'NETWORK_ERROR', originalError);
        this.name = 'AIOSAgentNetworkError';
        Object.setPrototypeOf(this, AIOSAgentNetworkError.prototype);
    }
}

/**
 * Error thrown when AIOS processing fails
 */
export class AIOSAgentProcessingError extends AIOSAgentError {
    constructor(
        message: string,
        public readonly mailId: string,
        public readonly receiptError?: string
    ) {
        super(message, 'PROCESSING_ERROR');
        this.name = 'AIOSAgentProcessingError';
        Object.setPrototypeOf(this, AIOSAgentProcessingError.prototype);
    }
}

/**
 * Error thrown when the SDK is not properly initialized
 */
export class AIOSAgentInitializationError extends AIOSAgentError {
    constructor(message: string) {
        super(message, 'INITIALIZATION_ERROR');
        this.name = 'AIOSAgentInitializationError';
        Object.setPrototypeOf(this, AIOSAgentInitializationError.prototype);
    }
}

/**
 * Type guard for AIOSAgentError
 */
export function isAIOSAgentError(error: unknown): error is AIOSAgentError {
    return error instanceof AIOSAgentError;
}

/**
 * Type guard for AIOSAgentTimeoutError
 */
export function isAIOSAgentTimeoutError(error: unknown): error is AIOSAgentTimeoutError {
    return error instanceof AIOSAgentTimeoutError;
}

/**
 * Type guard for AIOSAgentNetworkError
 */
export function isAIOSAgentNetworkError(error: unknown): error is AIOSAgentNetworkError {
    return error instanceof AIOSAgentNetworkError;
}

/**
 * Type guard for AIOSAgentProcessingError
 */
export function isAIOSAgentProcessingError(error: unknown): error is AIOSAgentProcessingError {
    return error instanceof AIOSAgentProcessingError;
}
