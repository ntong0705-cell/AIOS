/**
 * UI State Validation
 *
 * Validates UI state using Zod schema.
 */

import type { IUIState } from '../protocol/core';
import { UIStateSchema } from '../protocol/schema';

/**
 * Validate the UI state using Zod schema.
 * @throws Error if state is invalid
 */
export function validateState(state: IUIState): void {
  const result = UIStateSchema.safeParse(state);
  if (!result.success) {
    const issues = result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid UI state: ${issues}`);
  }
}

/** Maximum allowed dimension to prevent memory issues */
export const MAX_DIMENSION = 1000;

/**
 * Validate renderer dimensions.
 * @throws Error if width or height are invalid
 */
export function validateDimensions(width: number, height: number): void {
  if (!Number.isInteger(width) || width <= 0) {
    throw new Error(`Invalid width: ${width}. Must be a positive integer.`);
  }
  if (!Number.isInteger(height) || height <= 0) {
    throw new Error(`Invalid height: ${height}. Must be a positive integer.`);
  }
  if (width > MAX_DIMENSION) {
    throw new Error(`Invalid width: ${width}. Must not exceed ${MAX_DIMENSION}.`);
  }
  if (height > MAX_DIMENSION) {
    throw new Error(`Invalid height: ${height}. Must not exceed ${MAX_DIMENSION}.`);
  }
}
