import { z } from 'zod';

/**
 * Direct Channel Protocol Schemas
 *
 * Formal validation for JSON-RPC 2.0 style messages used in the
 * low-latency Direct Channel.
 * Moved from direct-channel-schema.ts to validation/ for cleaner separation.
 */

export const DirectChannelMethodSchema = z.enum([
  'vfs.read',
  'vfs.write',
  'vfs.exec',
  'simulate',
  'render',
  'metrics.all'
]);

export const DirectChannelRequestSchema = z.object({
  id: z.string().min(1),
  method: DirectChannelMethodSchema,
  params: z.record(z.string(), z.unknown()).optional(),
  session: z.record(z.string(), z.unknown()).optional(), // We'll use this as Partial<ISession>
});

export type DirectChannelRequest = z.infer<typeof DirectChannelRequestSchema>;

export const DirectChannelResponseSchema = z.object({
  id: z.string(),
  result: z.unknown().optional(),
  error: z.object({
    code: z.number(),
    message: z.string(),
    data: z.unknown().optional(),
  }).optional(),
  timestamp: z.number(),
  latencyMs: z.number(),
});

export type DirectChannelResponse = z.infer<typeof DirectChannelResponseSchema>;
