import { z } from 'zod';

// ==========================================
// 1. UI Component Schemas
// ==========================================

export const BoxPropsSchema = z.object({
  flexDirection: z.enum(['row', 'column']).optional(),
  padding: z.number().optional(),
  margin: z.number().optional(),
  borderStyle: z.enum(['single', 'double', 'round', 'classic', 'none']).optional(),
  borderColor: z.string().optional(),
  title: z.string().optional(),
  width: z.union([z.number(), z.string()]).optional(),
  height: z.union([z.number(), z.string()]).optional(),
  compact: z.boolean().optional(),
});

export const TextPropsSchema = z.object({
  content: z.string(),
  color: z.string().optional(),
  bold: z.boolean().optional(),
  wrap: z.enum(['wrap', 'truncate', 'truncate-end']).optional(),
  animation: z.enum(['typewriter', 'blink', 'glitch']).optional(),
});

export const ListPropsSchema = z.object({
  items: z.array(z.object({
    id: z.string(),
    label: z.string(),
    metadata: z.record(z.string(), z.any()).optional(),
  })),
  selectedIndex: z.number().optional(),
  title: z.string().optional(),
  columns: z.union([z.literal(1), z.literal(2)]).optional(),
});

export const InputPropsSchema = z.object({
  placeholder: z.string().optional(),
  value: z.string().optional(),
  label: z.string().optional(),
  type: z.enum(['text', 'password', 'number']).optional(),
  focused: z.boolean().optional(),
});

// Recursive schema for Virtual Node
const BaseNodeSchema = z.object({
  id: z.string().optional(),
  flexWeight: z.number().optional(),
  semanticRole: z.string().optional(),
});

export const TextNodeSchema: z.ZodType = BaseNodeSchema.extend({
  type: z.literal('text'),
  props: TextPropsSchema,
});

export const ListNodeSchema: z.ZodType = BaseNodeSchema.extend({
  type: z.literal('list'),
  props: ListPropsSchema,
});

export const InputNodeSchema: z.ZodType = BaseNodeSchema.extend({
  type: z.literal('input'),
  props: InputPropsSchema,
});

export const BoxNodeSchema: z.ZodType = BaseNodeSchema.extend({
  type: z.literal('box'),
  props: BoxPropsSchema,
  children: z.lazy(() => UIComponentSchema.array()).optional(),
});

export const UIComponentSchema: z.ZodType = z.union([
  BoxNodeSchema,
  TextNodeSchema,
  ListNodeSchema,
  InputNodeSchema,
]);

export const UIStateSchema = z.object({
  root: UIComponentSchema,
  focusedId: z.string().optional(),
  theme: z.enum(['dark', 'light']).optional(),
  lastUpdated: z.number(),
});

// ==========================================
// 2. System State & Metabolism Schemas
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

// ==========================================
// 3. Agent Action Schemas
// ==========================================

export const UpdateUIActionSchema = z.object({
  action: z.literal('UPDATE_UI'),
  patch: UIComponentSchema, // Root replacement for MVP
});

export const SystemOpActionSchema = z.object({
  action: z.literal('EXEC_SYS'),
  path: z.string(), // VFS path (e.g., /sys/energy)
  method: z.enum(['read', 'write', 'exec']),
  payload: z.any().optional(),
});

export const NavigateActionSchema = z.object({
  action: z.literal('NAVIGATE'),
  path: z.string(),
  params: z.record(z.string(), z.any()).optional(),
});

export const AgentActionSchema = z.union([
  UpdateUIActionSchema,
  SystemOpActionSchema,
  NavigateActionSchema,
]);

// Types inferred from Schemas
export type UIComponent = z.infer<typeof UIComponentSchema>;
export type UIState = z.infer<typeof UIStateSchema>;
export type AgentAction = z.infer<typeof AgentActionSchema>;
