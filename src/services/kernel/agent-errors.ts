/**
 * Agent Error Handling Utilities
 *
 * Centralized error handling for the AIOS agent, including
 * error message extraction, error UI components, and error events.
 */

import type { ISession, IAgentAction, IVirtualNode } from '@/schemas/core';
import type { AgentOutput } from '@/schemas/agent';
import type { ErrorEvent } from './streaming/types';
import { createErrorComponent } from '@/services/tools/vdom-helpers';

// ==========================================
// Error Handling Utilities
// ==========================================

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createErrorActions(error: unknown): IAgentAction[] {
  return [
    {
      type: 'UPDATE_UI',
      payload: {
        root: createErrorComponent(getErrorMessage(error)) as IVirtualNode,
      },
    },
  ];
}

export function createErrorOutput(error: unknown, session: ISession): AgentOutput {
  return {
    actions: createErrorActions(error),
    session,
    success: false,
    error: getErrorMessage(error),
  };
}

export function createErrorEvent(error: unknown): ErrorEvent {
  return {
    type: 'error',
    timestamp: Date.now(),
    error: getErrorMessage(error),
    originalError: error instanceof Error ? error : undefined,
  };
}

// ==========================================
// Validation Utilities
// ==========================================

export function validateInput(input: { message?: string; session?: { id?: string } }): string | null {
  if (!input?.message?.trim()) {
    return 'Message is required';
  }
  if (!input?.session?.id) {
    return 'Valid session is required';
  }
  return null;
}
