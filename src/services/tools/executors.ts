/**
 * AIOS Tools Executors
 *
 * Tool execution implementations.
 */

import { z } from 'zod';
import type { ISession, IAgentAction, IVirtualNode } from '@/schemas/core';
import type { ToolResult } from '@/schemas/agent';
import { UIComponentSchema } from '@/schemas/validation/tml';
import { getVFSDispatcher, type VFSOperation } from '@/services/vfs/dispatcher';
import { UpdateUIParamsSchema, SysOpParamsSchema } from './schemas';

/**
 * Validates a VDOM component against the schema.
 */
function validateUIComponent(component: unknown): { valid: boolean; error?: string } {
  const result = UIComponentSchema.safeParse(component);
  if (result.success) {
    return { valid: true };
  } else {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return { valid: false, error: issues };
  }
}

/**
 * update_ui tool: Updates the terminal UI with a new VDOM tree.
 */
export async function executeUpdateUI(
  params: z.infer<typeof UpdateUIParamsSchema>,
  _session: ISession
): Promise<ToolResult> {
  const validation = validateUIComponent(params.root);
  if (!validation.valid) {
    return {
      success: false,
      error: `Invalid VDOM: ${validation.error}`,
    };
  }

  const action: IAgentAction = {
    type: 'UPDATE_UI',
    payload: {
      root: params.root as IVirtualNode,
      focusedId: params.focusedId,
    },
  };

  const validatedRoot = params.root as { type: string };

  return {
    success: true,
    data: {
      message: 'UI updated successfully',
      componentType: validatedRoot.type ?? 'unknown',
    },
    action,
    actions: [action],
  };
}

/**
 * sys_op tool: Executes a system operation via VFS.
 */
export async function executeSysOp(
  params: z.infer<typeof SysOpParamsSchema>,
  session: ISession
): Promise<ToolResult> {
  const { path, method, payload } = params;
  const vfs = getVFSDispatcher();

  const validMethods = ['read', 'write', 'exec'] as const;
  if (!validMethods.includes(method)) {
    return {
      success: false,
      error: `Invalid VFS method: ${method}. Must be one of: ${validMethods.join(', ')}`,
    };
  }

  const result = await vfs.execute({
    path,
    operation: method as VFSOperation,
    data: payload,
    session,
  });

  if (!result.success) {
    return {
      success: false,
      error: result.error ?? 'VFS operation failed',
    };
  }

  const action: IAgentAction = {
    type: 'EXEC_SYS',
    payload: {
      path,
      method,
      payload,
      result: result.data,
    },
  };

  return {
    success: true,
    data: {
      path,
      method,
      result: result.data,
    },
    action,
    actions: [action],
  };
}
