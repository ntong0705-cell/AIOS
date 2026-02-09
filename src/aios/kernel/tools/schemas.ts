/**
 * AIOS Tools Schemas
 *
 * Zod schemas for tool parameter validation.
 */

import { z } from 'zod';
import { UIComponentSchema } from '../../protocol/vdom-schema';

/**
 * Schema for update_ui tool parameters.
 */
export const UpdateUIParamsSchema = z.object({
  root: z.lazy(() => UIComponentSchema).describe('Root UI component (box, text, list, or input)'),
  focusedId: z.string().optional().describe('ID of the element to focus'),
});

/**
 * Schema for sys_op tool parameters (VFS-based).
 */
export const SysOpParamsSchema = z.object({
  path: z.string().describe('VFS path (e.g., /sys/energy, /proc/mode)'),
  method: z.enum(['read', 'write', 'exec']).describe('VFS operation method'),
  payload: z.any().optional().describe('Data to write or command arguments for exec'),
});

/**
 * Schema for navigate tool parameters.
 */
export const NavigateParamsSchema = z.object({
  path: z.string().describe('Target path to navigate to'),
  params: z.record(z.string(), z.any()).optional().describe('Optional navigation parameters'),
});
