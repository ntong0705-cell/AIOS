import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Safely parses a JSON string.
 * @param str - The JSON string to parse
 * @returns The parsed value or null if parsing fails
 */
export function safeJsonParse<T>(str: string): T | null {
  try {
    return JSON.parse(str) as T;
  } catch {
    return null;
  }
}

/**
 * Creates a resolver function that maps tokens to values.
 * @param defaultValue - The default value to return for unrecognized tokens
 * @param map - A record mapping token strings to values
 * @returns A resolver function
 */
export function createResolver<T>(
  defaultValue: T,
  map: Record<string, T>
): (token: string | undefined) => T {
  return (token: string | undefined): T => {
    if (!token) return defaultValue;
    return map[token] ?? defaultValue;
  };
}

/**
 * Extracts a human-readable error message from an unknown error value.
 * @param error - The error value
 * @returns A string representation of the error
 */
export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Safely calls an optional hook function, catching and logging any errors.
 * @param hook - The hook function to call (may be undefined)
 * @param args - Arguments to pass to the hook
 */
export async function callHookSafely<T extends (...args: unknown[]) => unknown>(
  hook: T | undefined,
  ...args: Parameters<T>
): Promise<void> {
  if (!hook) return;

  try {
    await hook(...args);
  } catch (error) {
    console.error('[Hook] Failed:', getErrorMessage(error));
  }
}
