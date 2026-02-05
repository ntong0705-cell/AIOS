import { z } from 'zod';

// ==========================================
// 1. Primitive Definitions (The "Atoms")
// ==========================================

export const ComponentType = z.enum([
  'box', // A container with optional border
  'text', // Simple text content
  'input', // User text input field
  'select', // Single-choice menu
  'divider', // Horizontal line
]);

// Layout directions for containers
export const LayoutDirection = z.enum(['column', 'row']);

// ==========================================
// 2. Component Props Schemas
// ==========================================

const BaseProps = z.object({
  id: z
    .string()
    .describe("Unique ID for interaction referencing (e.g., 'btn_submit')"),
  flex: z.number().optional().describe('Flex grow factor (default: 0)'),
  width: z.union([z.number(), z.string()]).optional(),
  height: z.union([z.number(), z.string()]).optional(),
  padding: z.number().optional(),
});

export const BoxPropsSchema: z.ZodType<{
  id: string;
  direction: 'column' | 'row';
  borderStyle?: 'single' | 'double' | 'round' | 'bold';
  title?: string;
  children?: z.infer<typeof UIComponentSchema>[];
  flex?: number;
  width?: number | string;
  height?: number | string;
  padding?: number;
}> = BaseProps.extend({
  direction: LayoutDirection.default('column'),
  borderStyle: z.enum(['single', 'double', 'round', 'bold']).optional(),
  title: z.string().optional().describe('Title embedded in the border'),
  children: z.array(z.lazy(() => UIComponentSchema)).optional(),
});

export const TextPropsSchema = BaseProps.extend({
  content: z.string(),
  color: z.string().optional(),
  bold: z.boolean().optional(),
  align: z.enum(['left', 'center', 'right']).default('left'),
});

export const InputPropsSchema = BaseProps.extend({
  placeholder: z.string().optional(),
  value: z.string().default(''),
  label: z.string().optional(),
});

export const SelectOptionSchema = z.object({
  label: z.string(),
  value: z.string(),
});

export const SelectPropsSchema = BaseProps.extend({
  options: z.array(SelectOptionSchema),
  label: z.string().optional(),
  selectedIndex: z.number().optional(),
});

// ==========================================
// 3. The Unified Component Schema
// ==========================================

export const UIComponentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('box'), props: BoxPropsSchema }),
  z.object({ type: z.literal('text'), props: TextPropsSchema }),
  z.object({ type: z.literal('input'), props: InputPropsSchema }),
  z.object({ type: z.literal('select'), props: SelectPropsSchema }),
  z.object({ type: z.literal('divider'), props: BaseProps }),
]);

// ==========================================
// 4. The Screen Protocol (Agent Output)
// ==========================================

export const ScreenSchema = z.object({
  screenId: z
    .string()
    .describe("Current logic state ID (e.g., 'home_menu', 'confirm_dialog')"),
  layout: UIComponentSchema.describe('The root component tree'),
  // Metadata for the renderer to optimize or handle special cases
  meta: z
    .object({
      focusId: z
        .string()
        .optional()
        .describe('ID of the element that should have initial focus'),
      message: z
        .string()
        .optional()
        .describe('Hidden thought/log message from the agent'),
    })
    .optional(),
});

// ==========================================
// 5. The Interaction Protocol (Bridge Input)
// ==========================================

export const UserActionSchema = z.object({
  type: z.enum(['select', 'submit', 'type', 'navigation']),
  componentId: z.string(),
  value: z.any().optional(),
});

export type UIComponent = z.infer<typeof UIComponentSchema>;
export type ScreenDefinition = z.infer<typeof ScreenSchema>;
export type UserAction = z.infer<typeof UserActionSchema>;

export type BoxProps = z.infer<typeof BoxPropsSchema>;
export type TextProps = z.infer<typeof TextPropsSchema>;
export type InputProps = z.infer<typeof InputPropsSchema>;
export type SelectProps = z.infer<typeof SelectPropsSchema>;
export type SelectOption = z.infer<typeof SelectOptionSchema>;
