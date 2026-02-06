import { z } from 'zod';

// ==========================================
// 1. UI Component Schemas
// ==========================================

export const BoxPropsSchema = z.object({
  flexDirection: z.enum(['row', 'column']).optional(),
  padding: z.number().optional(),
  margin: z.number().optional(),
  borderStyle: z.enum(['single', 'double', 'round', 'classic']).optional(),
  borderColor: z.string().optional(),
  title: z.string().optional(),
  width: z.union([z.number(), z.string()]).optional(),
  height: z.union([z.number(), z.string()]).optional(),
});

export const TextPropsSchema = z.object({
  content: z.string(),
  color: z.string().optional(),
  bold: z.boolean().optional(),
  wrap: z.enum(['wrap', 'truncate', 'truncate-end']).optional(),
});

export const ListPropsSchema = z.object({
  items: z.array(z.object({
    id: z.string(),
    label: z.string(),
    metadata: z.record(z.any()).optional(),
  })),
  selectedIndex: z.number().optional(),
  title: z.string().optional(),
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
  // Type will be discriminated in the union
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
// 2. Agent Action Schemas
// ==========================================

export const UpdateUIActionSchema = z.object({
  action: z.literal('UPDATE_UI'), // Changed from 'update_ui' to uppercase
  patch: UIComponentSchema, // Ideally this would be a JSON patch, but replacing root for MVP
});

export const SystemOpActionSchema = z.object({
  action: z.literal('EXEC_SYS'), // Changed from 'sys_op' to uppercase
  command: z.string(),
  args: z.array(z.string()).optional(),
});

export const NavigateActionSchema = z.object({
  action: z.literal('NAVIGATE'),
  path: z.string(),
  params: z.record(z.any()).optional(),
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
