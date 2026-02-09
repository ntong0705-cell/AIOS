/**
 * SSR-safe storage utilities for localStorage operations.
 * Handles server-side rendering environments where window is undefined.
 */

export const storage = {
  /**
   * Get item from localStorage
   * @param key - Storage key
   * @returns Stored value or null if not found/error/SSR
   */
  get: (key: string): string | null => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn(`Failed to get item from localStorage: ${key}`, e);
      return null;
    }
  },

  /**
   * Set item in localStorage
   * @param key - Storage key
   * @param value - Value to store
   */
  set: (key: string, value: string): void => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn(`Failed to set item in localStorage: ${key}`, e);
    }
  },

  /**
   * Remove item from localStorage
   * @param key - Storage key
   */
  remove: (key: string): void => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.warn(`Failed to remove item from localStorage: ${key}`, e);
    }
  },

  /**
   * Clear all items from localStorage
   */
  clear: (): void => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.clear();
    } catch (e) {
      console.warn('Failed to clear localStorage', e);
    }
  },
};
