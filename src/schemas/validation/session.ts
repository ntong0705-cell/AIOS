import { z } from 'zod';

// ==========================================
// System State & Metabolism Validation Schemas
// ==========================================

export const SystemModeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('BOOT') }),
  z.object({ type: z.literal('ROOT'), view: z.enum(['launcher', 'dashboard']) }),
  z.object({ type: z.literal('APP'), appId: z.string(), appState: z.any() }),
  z.object({ type: z.literal('INTERRUPT'), priority: z.number(), message: z.string(), origin: z.string() }),
]);

export const MetabolismSchema = z.object({
  energy: z.number().min(0).max(100),
  heat: z.number(),
  load: z.number(),
});
