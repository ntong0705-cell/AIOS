/**
 * AIOS Virtual File System (VFS) Dispatcher
 *
 * Implements a Unix-like VFS layer for AIOS system operations.
 * All system state is abstracted as files in a virtual filesystem:
 *
 * /sys/energy      - System energy level (0-100)
 * /sys/heat        - System heat level (reasoning density)
 * /sys/load        - Cognitive load (context complexity)
 * /dev/ui/root     - UI root node (VDOM)
 * /dev/ui/focused  - Currently focused element ID
 * /proc/mode       - Current SystemMode (BOOT, ROOT, APP, INTERRUPT)
 * /proc/session    - Session metadata
 *
 * Operations: READ, WRITE, EXEC
 */

import type { ISession, IUIState, SystemMode, IVirtualNode } from '../protocol/core';
import type { Session } from '@/db/schema';
import { UIComponentSchema } from '../protocol/schema';

// ==========================================
// VFS Types
// ==========================================

export type VFSNodeType = 'file' | 'directory' | 'symlink';

export type VFSPermission = 'r' | 'w' | 'x' | 'rw' | 'rx' | 'wx' | 'rwx';

export interface VFSNode {
  path: string;
  type: VFSNodeType;
  data?: unknown;
  permissions: VFSPermission;
  owner: 'system' | 'user' | 'agent';
  metadata?: Record<string, unknown>;
}

export type VFSOperation = 'read' | 'write' | 'exec';

export interface VFSRequest {
  path: string;
  operation: VFSOperation;
  data?: unknown;
  session: ISession;
}

export interface VFSResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  metadata?: {
    path: string;
    operation: VFSOperation;
    timestamp: number;
  };
}

export type VFSHandler<T = unknown> = (
  request: VFSRequest
) => Promise<VFSResponse<T>> | VFSResponse<T>;

// ==========================================
// Input Validation Constants
// ==========================================

/** Maximum length for focused element ID strings */
const MAX_FOCUSED_ID_LENGTH = 256;

/** Maximum length for string data written to VFS */
const MAX_STRING_LENGTH = 10000;

/** Maximum heat value allowed */
const MAX_HEAT_VALUE = 1000;

/** Maximum energy value allowed */
const MAX_ENERGY_VALUE = 1000;

// ==========================================
// Input Validation Utilities
// ==========================================

/**
 * Validates and sanitizes a string value for VFS write operations.
 * @param value - The value to validate
 * @param maxLength - Maximum allowed length
 * @returns Validation result with sanitized value or error
 */
function validateStringValue(value: unknown, maxLength: number): { valid: boolean; value?: string; error?: string } {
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

  // Check for potentially dangerous characters/patterns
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
 * @param value - The value to validate
 * @param min - Minimum allowed value
 * @param max - Maximum allowed value
 * @param allowFloat - Whether to allow floating point numbers
 * @returns Validation result with sanitized value or error
 */
function validateNumericValue(
  value: unknown,
  min: number,
  max: number,
  allowFloat: boolean = true
): { valid: boolean; value?: number; error?: string } {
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
 * @param value - The value to validate
 * @returns Validation result with sanitized value or error
 */
function validateVDOMNode(value: unknown): { valid: boolean; value?: IVirtualNode; error?: string } {
  if (!value || typeof value !== 'object') {
    return { valid: false, error: 'VDOM root must be an object' };
  }

  // Use Zod schema for validation
  const result = UIComponentSchema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return { valid: false, error: `Invalid VDOM: ${issues}` };
  }

  return { valid: true, value: value as IVirtualNode };
}

/**
 * Validates system mode for /proc/mode write operations.
 * @param value - The value to validate
 * @returns Validation result with sanitized value or error
 */
function validateSystemMode(value: unknown): { valid: boolean; value?: SystemMode; error?: string } {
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

// ==========================================
// VFS Dispatcher
// ==========================================

export class VFSDispatcher {
  private handlers: Map<string, VFSHandler> = new Map();
  private nodeRegistry: Map<string, VFSNode> = new Map();

  constructor() {
    this.registerDefaultHandlers();
  }

  /**
   * Register a handler for a specific path.
   * Supports exact paths and wildcard patterns (e.g., /sys/*).
   */
  register(path: string, handler: VFSHandler, node?: Partial<VFSNode>): void {
    this.handlers.set(path, handler);

    if (node) {
      this.nodeRegistry.set(path, {
        path,
        type: 'file',
        permissions: 'rw',
        owner: 'system',
        ...node,
      });
    }
  }

  /**
   * Unregister a handler.
   */
  unregister(path: string): void {
    this.handlers.delete(path);
    this.nodeRegistry.delete(path);
  }

  /**
   * Execute a VFS operation.
   */
  async execute<T = unknown>(request: VFSRequest): Promise<VFSResponse<T>> {
    const { path, operation } = request;

    // Find handler - try exact match first, then wildcards
    let handler = this.handlers.get(path);

    if (!handler) {
      // Try wildcard patterns
      for (const [registeredPath, registeredHandler] of this.handlers) {
        if (this.matchWildcard(path, registeredPath)) {
          handler = registeredHandler;
          break;
        }
      }
    }

    if (!handler) {
      return {
        success: false,
        error: `ENOENT: no such file or directory: ${path}`,
        metadata: {
          path,
          operation,
          timestamp: Date.now(),
        },
      };
    }

    // Check permissions
    const node = this.nodeRegistry.get(path);
    if (node && !this.checkPermission(node.permissions, operation)) {
      return {
        success: false,
        error: `EACCES: permission denied: ${path}`,
        metadata: {
          path,
          operation,
          timestamp: Date.now(),
        },
      };
    }

    try {
      const response = await handler(request);
      return {
        ...response,
        metadata: {
          path,
          operation,
          timestamp: Date.now(),
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        metadata: {
          path,
          operation,
          timestamp: Date.now(),
        },
      };
    }
  }

  /**
   * Convenience method for READ operations.
   */
  async read<T = unknown>(path: string, session: ISession): Promise<VFSResponse<T>> {
    return this.execute<T>({ path, operation: 'read', session });
  }

  /**
   * Convenience method for WRITE operations.
   */
  async write<T = unknown>(
    path: string,
    data: unknown,
    session: ISession
  ): Promise<VFSResponse<T>> {
    return this.execute<T>({ path, operation: 'write', data, session });
  }

  /**
   * Convenience method for EXEC operations.
   */
  async exec<T = unknown>(
    path: string,
    cmd: string,
    args?: unknown[],
    session: ISession
  ): Promise<VFSResponse<T>> {
    return this.execute<T>({
      path,
      operation: 'exec',
      data: { cmd, args },
      session,
    });
  }

  /**
   * List all registered paths.
   */
  listPaths(): string[] {
    return Array.from(this.handlers.keys());
  }

  /**
   * Get node info for a path.
   */
  getNodeInfo(path: string): VFSNode | undefined {
    return this.nodeRegistry.get(path);
  }

  /**
   * Match a path against a wildcard pattern.
   * E.g., /sys/energy matches /sys/*
   */
  private matchWildcard(path: string, pattern: string): boolean {
    if (pattern.endsWith('/*')) {
      const prefix = pattern.slice(0, -1);
      return path.startsWith(prefix);
    }
    if (pattern.endsWith('/')) {
      return path.startsWith(pattern);
    }
    return path === pattern;
  }

  /**
   * Check if an operation is permitted.
   */
  private checkPermission(permissions: VFSPermission, operation: VFSOperation): boolean {
    const permMap: Record<VFSOperation, string> = {
      read: 'r',
      write: 'w',
      exec: 'x',
    };
    return permissions.includes(permMap[operation]);
  }

  // ==========================================
  // Default Handlers
  // ==========================================

  private registerDefaultHandlers(): void {
    // /sys/energy - System energy level
    this.register(
      '/sys/energy',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: req.session.metabolism?.energy ?? 100,
          };
        }
        if (req.operation === 'write') {
          // Validate input with strict bounds checking
          const validation = validateNumericValue(
            req.data,
            0,
            MAX_ENERGY_VALUE,
            true
          );

          if (!validation.valid) {
            return {
              success: false,
              error: `Invalid energy value: ${validation.error}`,
            };
          }

          // Additional constraint: energy should be 0-100 for normal operations
          if (validation.value! > 100) {
            return {
              success: false,
              error: 'Energy value must be between 0 and 100',
            };
          }

          return {
            success: true,
            data: validation.value,
          };
        }
        return {
          success: false,
          error: 'Operation not supported on /sys/energy',
        };
      },
      { type: 'file', permissions: 'rw', owner: 'system' }
    );

    // /sys/heat - System heat level
    this.register(
      '/sys/heat',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: req.session.metabolism?.heat ?? 0,
          };
        }
        if (req.operation === 'write') {
          // Validate input with strict bounds checking
          const validation = validateNumericValue(
            req.data,
            0,
            MAX_HEAT_VALUE,
            true
          );

          if (!validation.valid) {
            return {
              success: false,
              error: `Invalid heat value: ${validation.error}`,
            };
          }

          // Cap heat at 100 for normal operations
          return {
            success: true,
            data: Math.min(validation.value!, 100),
          };
        }
        return {
          success: false,
          error: 'Operation not supported on /sys/heat',
        };
      },
      { type: 'file', permissions: 'rw', owner: 'system' }
    );

    // /sys/load - Cognitive load
    this.register(
      '/sys/load',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: req.session.metabolism?.load ?? 0,
          };
        }
        return {
          success: false,
          error: '/sys/load is read-only',
        };
      },
      { type: 'file', permissions: 'r', owner: 'system' }
    );

    // /dev/ui/root - UI root node
    this.register(
      '/dev/ui/root',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: req.session.ui?.root,
          };
        }
        if (req.operation === 'write') {
          // Validate VDOM node using Zod schema
          const validation = validateVDOMNode(req.data);

          if (!validation.valid) {
            return {
              success: false,
              error: validation.error,
            };
          }

          return {
            success: true,
            data: validation.value,
          };
        }
        return {
          success: false,
          error: 'Operation not supported on /dev/ui/root',
        };
      },
      { type: 'file', permissions: 'rw', owner: 'agent' }
    );

    // /dev/ui/focused - Focused element ID
    this.register(
      '/dev/ui/focused',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: req.session.ui?.focusedId ?? null,
          };
        }
        if (req.operation === 'write') {
          // Validate focused ID as a string with length limit
          const validation = validateStringValue(req.data, MAX_FOCUSED_ID_LENGTH);

          if (!validation.valid) {
            return {
              success: false,
              error: validation.error,
            };
          }

          return {
            success: true,
            data: validation.value,
          };
        }
        return {
          success: false,
          error: 'Operation not supported on /dev/ui/focused',
        };
      },
      { type: 'file', permissions: 'rw', owner: 'agent' }
    );

    // /proc/mode - System mode
    this.register(
      '/proc/mode',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: req.session.mode ?? { type: 'BOOT' },
          };
        }
        if (req.operation === 'write') {
          // Validate system mode
          const validation = validateSystemMode(req.data);

          if (!validation.valid) {
            return {
              success: false,
              error: validation.error,
            };
          }

          return {
            success: true,
            data: validation.value,
          };
        }
        if (req.operation === 'exec') {
          const execData = req.data as { cmd?: string; args?: unknown[] };
          const { cmd } = execData;

          if (cmd === 'switch') {
            const { args } = execData;
            const newMode = args?.[0];

            if (!newMode || typeof newMode !== 'string') {
              return {
                success: false,
                error: 'Mode switch requires a valid mode argument',
              };
            }

            const validModes = ['BOOT', 'ROOT', 'APP', 'INTERRUPT'];
            const upperMode = newMode.toUpperCase();

            if (!validModes.includes(upperMode)) {
              return {
                success: false,
                error: `Invalid mode: ${newMode}. Must be one of: ${validModes.join(', ')}`,
              };
            }

            return {
              success: true,
              data: { type: upperMode },
            };
          }
          return {
            success: false,
            error: `Unknown command: ${cmd}`,
          };
        }
        return {
          success: false,
          error: 'Operation not supported on /proc/mode',
        };
      },
      { type: 'file', permissions: 'rwx', owner: 'system' }
    );

    // /proc/session - Session metadata
    this.register(
      '/proc/session',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: {
              id: req.session.id,
              turnCount: req.session.turnCount,
              context: req.session.context,
            },
          };
        }
        return {
          success: false,
          error: '/proc/session is read-only',
        };
      },
      { type: 'file', permissions: 'r', owner: 'system' }
    );

    // /sys - System directory
    this.register(
      '/sys',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: ['energy', 'heat', 'load'],
          };
        }
        return {
          success: false,
          error: '/sys is a directory',
        };
      },
      { type: 'directory', permissions: 'r', owner: 'system' }
    );

    // /dev/ui - UI directory
    this.register(
      '/dev/ui',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: ['root', 'focused'],
          };
        }
        return {
          success: false,
          error: '/dev/ui is a directory',
        };
      },
      { type: 'directory', permissions: 'r', owner: 'system' }
    );

    // /proc - Proc directory
    this.register(
      '/proc',
      (req) => {
        if (req.operation === 'read') {
          return {
            success: true,
            data: ['mode', 'session'],
          };
        }
        return {
          success: false,
          error: '/proc is a directory',
        };
      },
      { type: 'directory', permissions: 'r', owner: 'system' }
    );
  }
}

// ==========================================
// Singleton Instance
// ==========================================

let globalDispatcher: VFSDispatcher | null = null;

/**
 * Get the global VFS dispatcher instance.
 */
export function getVFSDispatcher(): VFSDispatcher {
  if (!globalDispatcher) {
    globalDispatcher = new VFSDispatcher();
  }
  return globalDispatcher;
}

/**
 * Reset the global VFS dispatcher (useful for testing).
 */
export function resetVFSDispatcher(): void {
  globalDispatcher = null;
}

// ==========================================
// Helper Functions
// ==========================================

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
