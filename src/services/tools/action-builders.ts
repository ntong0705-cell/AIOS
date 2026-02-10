/**
 * AIOS Action Builders
 *
 * Helper functions for creating agent actions.
 */

import type { IAgentAction, IVirtualNode } from '@/schemas/core';
import type { UIComponent } from '@/schemas/agent';

/**
 * Creates an UPDATE_UI action from a VDOM component.
 * Note: Component should be validated before calling this function.
 */
export function createUpdateUIAction(
  component: UIComponent,
  focusedId?: string
): IAgentAction {
  return {
    type: 'UPDATE_UI',
    payload: {
      root: component as IVirtualNode,
      focusedId,
    },
  };
}

/**
 * Creates an EXEC_SYS action.
 */
export function createSysOpAction(command: string, args: string[] = []): IAgentAction {
  return {
    type: 'EXEC_SYS',
    payload: {
      command,
      args,
    },
  };
}

/**
 * Creates a NAVIGATE action.
 */
export function createNavigateAction(path: string, params?: Record<string, any>): IAgentAction {
  return {
    type: 'NAVIGATE',
    payload: {
      path,
      params,
    },
  };
}
