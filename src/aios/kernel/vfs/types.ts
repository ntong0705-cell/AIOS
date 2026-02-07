/**
 * AIOS VFS Types
 *
 * Type definitions for the Virtual File System.
 */

import type { ISession } from '../../protocol/core';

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
