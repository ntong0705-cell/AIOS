/**
 * AIOS VFS Dispatcher
 *
 * Implements a Unix-like VFS layer for AIOS system operations.
 */

import type { ISession, IUIState, SystemMode, IVirtualNode } from '../../protocol/core';
import type { VFSNode, VFSOperation, VFSRequest, VFSResponse, VFSHandler } from './types';

// Re-export VFSOperation for consumers of this module
export type { VFSOperation } from './types';
import {
  validateStringValue,
  validateNumericValue,
  validateVDOMNode,
  validateSystemMode,
  MAX_FOCUSED_ID_LENGTH,
  MAX_ENERGY_VALUE,
  MAX_HEAT_VALUE,
} from './validators';

// ==========================================
// Handler Response Helpers
// ==========================================

const success = <T>(data: T): { success: true; data: T } => ({ success: true, data });

const error = (message: string): { success: false; error: string } => ({ success: false, error: message });

// ==========================================
// Path Handlers
// ==========================================

const handleEnergy: VFSHandler = (req) => {
  if (req.operation === 'read') {
    return success(req.session.metabolism?.energy ?? 100);
  }

  if (req.operation === 'write') {
    const validation = validateNumericValue(req.data, 0, MAX_ENERGY_VALUE, true);

    if (!validation.valid) {
      return error(`Invalid energy value: ${validation.error}`);
    }

    if (validation.value! > MAX_ENERGY_VALUE) {
      return error(`Energy value must be between 0 and ${MAX_ENERGY_VALUE}`);
    }

    return success(validation.value);
  }

  return error('Operation not supported on /sys/energy');
};

const handleHeat: VFSHandler = (req) => {
  if (req.operation === 'read') {
    return success(req.session.metabolism?.heat ?? 0);
  }

  if (req.operation === 'write') {
    const validation = validateNumericValue(req.data, 0, MAX_HEAT_VALUE, true);

    if (!validation.valid) {
      return error(`Invalid heat value: ${validation.error}`);
    }

    return success(Math.min(validation.value!, 100));
  }

  return error('Operation not supported on /sys/heat');
};

const handleLoad: VFSHandler = (req) => {
  if (req.operation === 'read') {
    return success(req.session.metabolism?.load ?? 0);
  }

  return error('/sys/load is read-only');
};

const handleUIRoot: VFSHandler = (req) => {
  if (req.operation === 'read') {
    return success(req.session.ui?.root);
  }

  if (req.operation === 'write') {
    const validation = validateVDOMNode(req.data);

    if (!validation.valid) {
      return error(validation.error!);
    }

    return success(validation.value);
  }

  return error('Operation not supported on /dev/ui/root');
};

const handleUIFocused: VFSHandler = (req) => {
  if (req.operation === 'read') {
    return success(req.session.ui?.focusedId ?? null);
  }

  if (req.operation === 'write') {
    const validation = validateStringValue(req.data, MAX_FOCUSED_ID_LENGTH);

    if (!validation.valid) {
      return error(validation.error!);
    }

    return success(validation.value);
  }

  return error('Operation not supported on /dev/ui/focused');
};

const VALID_MODES = ['BOOT', 'ROOT', 'APP', 'INTERRUPT'] as const;

const handleMode: VFSHandler = (req) => {
  if (req.operation === 'read') {
    return success(req.session.mode ?? { type: 'BOOT' });
  }

  if (req.operation === 'write') {
    const validation = validateSystemMode(req.data);

    if (!validation.valid) {
      return error(validation.error!);
    }

    return success(validation.value);
  }

  if (req.operation === 'exec') {
    const execData = req.data as { cmd?: string; args?: unknown[] };
    const { cmd, args } = execData;

    if (cmd !== 'switch') {
      return error(`Unknown command: ${cmd}`);
    }

    const newMode = args?.[0];

    if (!newMode || typeof newMode !== 'string') {
      return error('Mode switch requires a valid mode argument');
    }

    const upperMode = newMode.toUpperCase();

    if (!VALID_MODES.includes(upperMode as typeof VALID_MODES[number])) {
      return error(`Invalid mode: ${newMode}. Must be one of: ${VALID_MODES.join(', ')}`);
    }

    return success({ type: upperMode });
  }

  return error('Operation not supported on /proc/mode');
};

const handleSession: VFSHandler = (req) => {
  if (req.operation === 'read') {
    return success({
      id: req.session.id,
      turnCount: req.session.turnCount,
      context: req.session.context,
    });
  }

  return error('/proc/session is read-only');
};

const createDirectoryHandler = (entries: string[], path: string): VFSHandler => (req) => {
  if (req.operation === 'read') {
    return success(entries);
  }

  return error(`${path} is a directory`);
};

// ==========================================
// Node Definitions
// ==========================================

const NODE_DEFINITIONS: Array<{ path: string; handler: VFSHandler; node: Partial<VFSNode> }> = [
  { path: '/sys/energy', handler: handleEnergy, node: { type: 'file', permissions: 'rw', owner: 'system' } },
  { path: '/sys/heat', handler: handleHeat, node: { type: 'file', permissions: 'rw', owner: 'system' } },
  { path: '/sys/load', handler: handleLoad, node: { type: 'file', permissions: 'r', owner: 'system' } },
  { path: '/dev/ui/root', handler: handleUIRoot, node: { type: 'file', permissions: 'rw', owner: 'agent' } },
  { path: '/dev/ui/focused', handler: handleUIFocused, node: { type: 'file', permissions: 'rw', owner: 'agent' } },
  { path: '/proc/mode', handler: handleMode, node: { type: 'file', permissions: 'rwx', owner: 'system' } },
  { path: '/proc/session', handler: handleSession, node: { type: 'file', permissions: 'r', owner: 'system' } },
  { path: '/sys', handler: createDirectoryHandler(['energy', 'heat', 'load'], '/sys'), node: { type: 'directory', permissions: 'r', owner: 'system' } },
  { path: '/dev/ui', handler: createDirectoryHandler(['root', 'focused'], '/dev/ui'), node: { type: 'directory', permissions: 'r', owner: 'system' } },
  { path: '/proc', handler: createDirectoryHandler(['mode', 'session'], '/proc'), node: { type: 'directory', permissions: 'r', owner: 'system' } },
];

// ==========================================
// VFS Dispatcher Class
// ==========================================

/**
 * VFS Dispatcher class that manages virtual filesystem operations.
 */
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

    const handler = this.findHandler(path);

    if (!handler) {
      return this.createErrorResponse(path, operation, `ENOENT: no such file or directory: ${path}`);
    }

    const node = this.nodeRegistry.get(path);
    if (node && !this.checkPermission(node.permissions, operation)) {
      return this.createErrorResponse(path, operation, `EACCES: permission denied: ${path}`);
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
      } as VFSResponse<T>;
    } catch (error) {
      return this.createErrorResponse(
        path,
        operation,
        error instanceof Error ? error.message : String(error)
      );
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
    session?: ISession
  ): Promise<VFSResponse<T>> {
    if (!session) {
      throw new Error('Session is required for exec operations');
    }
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
   * Find handler for a path (exact match or wildcard).
   */
  private findHandler(path: string): VFSHandler | undefined {
    const exactHandler = this.handlers.get(path);
    if (exactHandler) return exactHandler;

    for (const [registeredPath, registeredHandler] of this.handlers) {
      if (this.matchWildcard(path, registeredPath)) {
        return registeredHandler;
      }
    }

    return undefined;
  }

  /**
   * Create an error response with metadata.
   */
  private createErrorResponse(path: string, operation: VFSOperation, error: string): VFSResponse<never> {
    return {
      success: false,
      error,
      metadata: {
        path,
        operation,
        timestamp: Date.now(),
      },
    };
  }

  /**
   * Match a path against a wildcard pattern.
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
  private checkPermission(permissions: string, operation: VFSOperation): boolean {
    const permMap: Record<VFSOperation, string> = {
      read: 'r',
      write: 'w',
      exec: 'x',
    };
    return permissions.includes(permMap[operation]);
  }

  /**
   * Register default VFS handlers.
   */
  private registerDefaultHandlers(): void {
    for (const { path, handler, node } of NODE_DEFINITIONS) {
      this.register(path, handler, node);
    }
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
