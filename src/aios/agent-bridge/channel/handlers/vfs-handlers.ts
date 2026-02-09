/**
 * VFS Handlers for Direct Channel
 *
 * Handles VFS read, write, and exec operations for the Direct Channel.
 */

import type { ISession } from '../../../protocol/core';
import { getVFSDispatcher } from '../../../kernel/vfs/dispatcher';

/**
 * Validate that a VFS path is absolute and doesn't contain parent references.
 */
function validateVFSPath(path: string): void {
  if (!path.startsWith('/')) {
    throw new Error('VFS path must be absolute (start with /)');
  }
  if (path.includes('..')) {
    throw new Error('VFS path cannot contain parent directory references');
  }
}

/**
 * Create a minimal ISession from partial context.
 */
function createSession(context: Partial<ISession>): ISession {
  return {
    id: context.id || `direct_${Date.now()}`,
    turnCount: context.turnCount || 0,
    mode: context.mode || { type: 'BOOT' },
    context: context.context || {},
    history: context.history || [],
    metabolism: {
      energy: context.metabolism?.energy ?? 100,
      heat: context.metabolism?.heat ?? 0,
      load: context.metabolism?.load ?? 0,
    },
    ui: context.ui || {
      root: {
        type: 'box',
        props: { title: 'Direct Session' },
        children: []
      },
      focusedId: undefined,
      lastUpdated: Date.now()
    },
  };
}

export async function handleVFSRead(
  params: Record<string, unknown>,
  sessionContext: Partial<ISession>
): Promise<unknown> {
  const path = params.path as string;
  if (!path) {
    throw new Error('Missing required parameter: path');
  }

  validateVFSPath(path);

  const dispatcher = getVFSDispatcher();
  const session = createSession(sessionContext);

  const response = await dispatcher.read(path, session);

  if (!response.success) {
    throw new Error(response.error || 'VFS read failed');
  }

  return response.data;
}

export async function handleVFSWrite(
  params: Record<string, unknown>,
  sessionContext: Partial<ISession>
): Promise<unknown> {
  const path = params.path as string;
  const data = params.data;

  if (!path) {
    throw new Error('Missing required parameter: path');
  }

  validateVFSPath(path);

  const dispatcher = getVFSDispatcher();
  const session = createSession(sessionContext);

  const response = await dispatcher.write(path, data, session);

  if (!response.success) {
    throw new Error(response.error || 'VFS write failed');
  }

  return response.data;
}

export async function handleVFSExec(
  params: Record<string, unknown>,
  sessionContext: Partial<ISession>
): Promise<unknown> {
  const path = params.path as string;
  const cmd = params.cmd as string;
  const args = params.args as unknown[] | undefined;

  if (!path) {
    throw new Error('Missing required parameter: path');
  }

  validateVFSPath(path);

  const dispatcher = getVFSDispatcher();
  const session = createSession(sessionContext);

  const response = await dispatcher.exec(path, cmd, args, session);

  if (!response.success) {
    throw new Error(response.error || 'VFS exec failed');
  }

  return response.data;
}
