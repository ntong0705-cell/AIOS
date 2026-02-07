/**
 * AIOS VFS Path Utilities
 *
 * Helper functions for VFS path manipulation.
 */

/**
 * Parse a VFS path and extract components.
 * E.g., /sys/energy -> ['sys', 'energy']
 */
export function parseVFSPath(path: string): string[] {
  return path.split('/').filter(Boolean);
}

/**
 * Build a VFS path from components.
 * E.g., ['sys', 'energy'] -> /sys/energy
 */
export function buildVFSPath(components: string[]): string {
  return '/' + components.join('/');
}

/**
 * Get the parent directory of a path.
 * E.g., /sys/energy -> /sys
 */
export function getParentPath(path: string): string | null {
  const components = parseVFSPath(path);
  if (components.length <= 1) return null;
  return buildVFSPath(components.slice(0, -1));
}

/**
 * Get the basename of a path.
 * E.g., /sys/energy -> energy
 */
export function getBasename(path: string): string {
  const components = parseVFSPath(path);
  return components[components.length - 1] ?? '';
}
