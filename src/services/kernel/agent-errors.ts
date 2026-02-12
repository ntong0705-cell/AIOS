/**
 * Agent Error Handling Utilities
 *
 * Centralized error handling for the AIOS agent, including
 * error message extraction, error UI components, and error events.
 */


// ==========================================
// Error Handling Utilities
// ==========================================

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
