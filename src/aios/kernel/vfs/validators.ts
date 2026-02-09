/**
 * AIOS VFS Validators
 *
 * Input validation functions for VFS operations.
 */

import type { IVirtualNode, SystemMode } from '../../protocol/core';
import { UIComponentSchema } from '../../protocol/vdom-schema';

/** Maximum length for focused element ID strings */
export const MAX_FOCUSED_ID_LENGTH = 256;

/** Maximum length for string data written to VFS */
export const MAX_STRING_LENGTH = 10000;

/** Maximum heat value allowed */
export const MAX_HEAT_VALUE = 1000;

/** Maximum energy value allowed */
export const MAX_ENERGY_VALUE = 100;

/**
 * Validates and sanitizes a string value for VFS write operations.
 */
export function validateStringValue(
  value: unknown,
  maxLength: number
): { valid: boolean; value?: string; error?: string } {
  if (value === null || value === undefined) {
    return { valid: true, value: '' };
  }

  const strValue = String(value);

  if (strValue.length > maxLength) {
    return {
      valid: false,
      error: `String value exceeds maximum length of ${maxLength} characters`,
    };
  }

  const dangerousPatterns = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
  if (dangerousPatterns.test(strValue)) {
    return {
      valid: false,
      error: 'String value contains invalid characters',
    };
  }

  return { valid: true, value: strValue };
}

/**
 * Validates a numeric value for VFS write operations.
 */
export function validateNumericValue(
  value: unknown,
  min: number,
  max: number,
  allowFloat: boolean = true
): { valid: boolean; value?: number; error?: string } {
  // Explicitly reject null and undefined
  if (value === null || value === undefined) {
    return { valid: false, error: 'Value cannot be null or undefined' };
  }

  const numValue = allowFloat ? Number(value) : Math.trunc(Number(value));

  if (isNaN(numValue)) {
    return { valid: false, error: 'Value must be a valid number' };
  }

  if (!allowFloat && numValue !== Number(value)) {
    return { valid: false, error: 'Value must be an integer' };
  }

  if (numValue < min || numValue > max) {
    return { valid: false, error: `Value must be between ${min} and ${max}` };
  }

  return { valid: true, value: numValue };
}

/**
 * Validates a VDOM node for /dev/ui/root write operations.
 */
export function validateVDOMNode(value: unknown): { valid: boolean; value?: IVirtualNode; error?: string } {
  if (!value || typeof value !== 'object') {
    return { valid: false, error: 'VDOM root must be an object' };
  }

  const result = UIComponentSchema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return { valid: false, error: `Invalid VDOM: ${issues}` };
  }

  return { valid: true, value: value as IVirtualNode };
}

/**
 * Validates system mode for /proc/mode write operations.
 */
export function validateSystemMode(value: unknown): { valid: boolean; value?: SystemMode; error?: string } {
  if (!value || typeof value !== 'object') {
    return { valid: false, error: 'System mode must be an object' };
  }

  const mode = value as { type?: string };
  if (!mode.type) {
    return { valid: false, error: 'System mode must have a "type" property' };
  }

  const validModes = ['BOOT', 'ROOT', 'APP', 'INTERRUPT'];
  if (!validModes.includes(mode.type)) {
    return { valid: false, error: `Invalid mode type. Must be one of: ${validModes.join(', ')}` };
  }

  return { valid: true, value: value as SystemMode };
}
