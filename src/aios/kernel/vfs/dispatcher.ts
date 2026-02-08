/**
 * AIOS VFS Dispatcher
 *
 * Implements a Unix-like VFS layer for AIOS system operations.
 * Refactored to use registry pattern for handler management.
 */

import type { ISession, SystemMode } from '../../protocol/core';
import type { VFSNode, VFSOperation, VFSRequest, VFSResponse, VFSHandler } from './types';
import { getDiagnostics } from '../diagnostics';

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
// Session Data Access Layer
// ==========================================

/** Extracts metabolism metrics from session with safe defaults */
const getMetabolism = (session: ISession) => ({
  energy: session.metabolism?.energy ?? 100,
  heat: session.metabolism?.heat ?? 0,
  load: session.metabolism?.load ?? 0,
});

/** Extracts UI state from session with safe defaults */
const getUIState = (session: ISession) => ({
  root: session.ui?.root,
  focusedId: session.ui?.focusedId ?? null,
});

/** Extracts session metadata */
const getSessionInfo = (session: ISession) => ({
  id: session.id,
  turnCount: session.turnCount,
  context: session.context,
});

// ==========================================
// Validation Middleware
// ==========================================

type ValidationResult<T> = { valid: true; value: T } | { valid: false; error: string };

/** Creates a validated write handler with early return pattern */
const withValidation = <T>(
  validate: (data: unknown) => { valid: boolean; value?: T; error?: string },
  handler: (value: T) => ReturnType<VFSHandler>
): VFSHandler => {
  return (req) => {
    if (req.operation !== 'write') {
      return error('Operation not supported');
    }
    const result = validate(req.data);
    if (!result.valid) {
      return error(result.error!);
    }
    return handler(result.value!);
  };
};

/** Creates a read-only handler that extracts data from session */
const createReadHandler = <T>(getter: (session: ISession) => T): VFSHandler => {
  return (req) => {
    if (req.operation !== 'read') {
      return error('Read-only');
    }
    return success(getter(req.session));
  };
};

/** Creates a handler with read and validated write support */
const createReadWriteHandler = <T>(
  getter: (session: ISession) => T,
  validate: (data: unknown) => { valid: boolean; value?: T; error?: string },
  errorPrefix?: string
): VFSHandler => {
  return (req) => {
    if (req.operation === 'read') {
      return success(getter(req.session));
    }
    if (req.operation === 'write') {
      const result = validate(req.data);
      if (!result.valid) {
        const message = errorPrefix ? `${errorPrefix}: ${result.error}` : result.error!;
        return error(message);
      }
      return success(result.value!);
    }
    return error('Operation not supported');
  };
};

// ==========================================
// Command Registry for Exec Handlers
// ==========================================

type ExecCommand = (args: unknown[], session: ISession) => ReturnType<VFSHandler>;

const VALID_MODES = ['BOOT', 'ROOT', 'APP', 'INTERRUPT'] as const;

/** Command registry for /proc/mode exec operations */
const MODE_COMMANDS: Record<string, ExecCommand> = {
  switch: (args) => {
    const newMode = args?.[0];
    if (!newMode || typeof newMode !== 'string') {
      return error('Mode switch requires a valid mode argument');
    }
    const upperMode = newMode.toUpperCase();
    if (!VALID_MODES.includes(upperMode as typeof VALID_MODES[number])) {
      return error(`Invalid mode: ${newMode}. Must be one of: ${VALID_MODES.join(', ')}`);
    }
    return success({ type: upperMode });
  },
};

/** Command registry for /sys/debug exec operations */
const DEBUG_COMMANDS: Record<string, ExecCommand> = {
  dry_run: (args) => {
    if (!args?.length) {
      return error('dry_run requires a TML string argument');
    }
    const { simulateTML } = require('../../tml/pipeline');
    return success(simulateTML(args[0] as string));
  },
};

/** Creates an exec-capable handler with command registry */
const createExecHandler = (
  readGetter: (session: ISession) => unknown,
  commands: Record<string, ExecCommand>,
  writeValidator?: (data: unknown) => { valid: boolean; value?: unknown; error?: string }
): VFSHandler => {
  return (req) => {
    if (req.operation === 'read') {
      return success(readGetter(req.session));
    }

    if (req.operation === 'write' && writeValidator) {
      const result = writeValidator(req.data);
      if (!result.valid) {
        return error(result.error!);
      }
      return success(result.value);
    }

    if (req.operation === 'exec') {
      const { cmd, args } = req.data as { cmd?: string; args?: unknown[] };
      const command = commands[cmd ?? ''];
      if (!command) {
        const available = Object.keys(commands).join(', ');
        return error(`Unknown command: ${cmd}. Available: ${available || 'none'}`);
      }
      return command(args ?? [], req.session);
    }

    return error('Operation not supported');
  };
};

// ==========================================
// ANDT Debug Data Access
// ==========================================

const getNeuralTraceData = () => {
  const { getDiagnostics } = require('../diagnostics');
  const events = getDiagnostics()
    .getRecentEvents(20)
    .filter((e: { metadata?: { traceId?: string } }) => e.metadata?.traceId)
    .map((e: { metadata: { traceId: string; causality?: string; impact?: string }; type: string; timestamp: number }) => ({
      traceId: e.metadata!.traceId,
      type: e.type,
      causality: e.metadata!.causality,
      impact: e.metadata!.impact,
      timestamp: e.timestamp,
    }));
  return { traces: events, count: events.length };
};

const getContextAuditData = () => {
  const { getContextScanner } = require('../context-audit');
  return getContextScanner().getAuditJSON();
};

const getMetabolicROIData = (session: ISession) => {
  const { getDiagnostics } = require('../diagnostics');
  const telemetry = getDiagnostics().getTelemetry();
  const energy = session.metabolism?.energy ?? 100;
  const pixels = telemetry.pixelDensityHistory.length > 0
    ? telemetry.pixelDensityHistory[telemetry.pixelDensityHistory.length - 1] * 600
    : 0;
  const roi = energy > 0 ? (pixels / energy) : 0;

  return {
    roi,
    energy,
    renderedPixels: Math.floor(pixels),
    telemetry,
  };
};

// ==========================================
// Handler Registry
// ==========================================

interface HandlerDefinition {
  path: string;
  handler: VFSHandler;
  node: Partial<VFSNode>;
}

/** Registry of all VFS handlers using factory functions */
const HANDLER_REGISTRY: HandlerDefinition[] = [
  // System nodes - using factory functions for consistency
  {
    path: '/sys/energy',
    handler: createReadWriteHandler(
      (s) => getMetabolism(s).energy,
      (d) => validateNumericValue(d, 0, MAX_ENERGY_VALUE, true),
      'Invalid energy value'
    ),
    node: { type: 'file', permissions: 'rw', owner: 'system' },
  },
  {
    path: '/sys/heat',
    handler: createReadWriteHandler(
      (s) => getMetabolism(s).heat,
      (d) => {
        const result = validateNumericValue(d, 0, MAX_HEAT_VALUE, true);
        return result.valid ? { ...result, value: Math.min(result.value!, 100) } : result;
      },
      'Invalid heat value'
    ),
    node: { type: 'file', permissions: 'rw', owner: 'system' },
  },
  {
    path: '/sys/load',
    handler: createReadHandler((s) => getMetabolism(s).load),
    node: { type: 'file', permissions: 'r', owner: 'system' },
  },
  {
    path: '/sys/log',
    handler: createReadHandler(() => getDiagnostics().getFormattedLogs()),
    node: { type: 'file', permissions: 'r', owner: 'system' },
  },
  {
    path: '/sys/telemetry',
    handler: createReadHandler(() => getDiagnostics().getFormattedTelemetry()),
    node: { type: 'file', permissions: 'r', owner: 'system' },
  },

  // ANDT Debug nodes
  {
    path: '/sys/debug/neural_trace',
    handler: createReadHandler(getNeuralTraceData),
    node: { type: 'file', permissions: 'r', owner: 'system' },
  },
  {
    path: '/sys/debug/context_audit',
    handler: createReadHandler(getContextAuditData),
    node: { type: 'file', permissions: 'r', owner: 'system' },
  },
  {
    path: '/sys/debug/metabolic_roi',
    handler: createReadHandler(getMetabolicROIData),
    node: { type: 'file', permissions: 'r', owner: 'system' },
  },
  {
    path: '/sys/debug',
    handler: createExecHandler(
      () => ({
        available_commands: ['dry_run'],
        usage: 'EXEC_SYS(debug, dry_run, tml_string)',
        description: 'Zero-cost pre-flight check for TML validity',
      }),
      DEBUG_COMMANDS
    ),
    node: { type: 'file', permissions: 'rx', owner: 'system' },
  },

  // Device nodes
  {
    path: '/dev/ui/root',
    handler: createReadWriteHandler(
      (s) => getUIState(s).root,
      validateVDOMNode
    ),
    node: { type: 'file', permissions: 'rw', owner: 'agent' },
  },
  {
    path: '/dev/ui/focused',
    handler: createReadWriteHandler(
      (s) => getUIState(s).focusedId,
      (d) => validateStringValue(d, MAX_FOCUSED_ID_LENGTH)
    ),
    node: { type: 'file', permissions: 'rw', owner: 'agent' },
  },

  // Process nodes
  {
    path: '/proc/mode',
    handler: createExecHandler(
      (s) => s.mode ?? { type: 'BOOT' },
      MODE_COMMANDS,
      validateSystemMode
    ),
    node: { type: 'file', permissions: 'rwx', owner: 'system' },
  },
  {
    path: '/proc/session',
    handler: createReadHandler(getSessionInfo),
    node: { type: 'file', permissions: 'r', owner: 'system' },
  },

  // Directory listings
  {
    path: '/sys',
    handler: createReadHandler(() => ['energy', 'heat', 'load', 'log', 'telemetry', 'debug']),
    node: { type: 'directory', permissions: 'r', owner: 'system' },
  },
  {
    path: '/dev/ui',
    handler: createReadHandler(() => ['root', 'focused']),
    node: { type: 'directory', permissions: 'r', owner: 'system' },
  },
  {
    path: '/proc',
    handler: createReadHandler(() => ['mode', 'session']),
    node: { type: 'directory', permissions: 'r', owner: 'system' },
  },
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
      // Extract traceId from session context if available
      const traceId = request.session.context?.traceId as string | undefined;
      getDiagnostics().logEvent(
        'VFS_DENIED',
        `Permission denied for ${operation} on ${path}`,
        'ERROR',
        {
          path,
          operation,
          traceId,
          causality: traceId
            ? `ToolCall:EXEC_SYS -> VFS_DENIED on ${path}`
            : undefined,
          impact: 'Agent action blocked by permission system',
        }
      );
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
    for (const { path, handler, node } of HANDLER_REGISTRY) {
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
