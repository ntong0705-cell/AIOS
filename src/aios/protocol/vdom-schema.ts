/**
 * VDOM Zod Schemas
 *
 * Re-export shim: All schemas now live in @/schemas/vdom-schema
 * This file maintains backward compatibility during migration.
 */
export {
  BoxPropsSchema,
  TextPropsSchema,
  ListPropsSchema,
  InputPropsSchema,
  TextNodeSchema,
  ListNodeSchema,
  InputNodeSchema,
  BoxNodeSchema,
  UIComponentSchema,
  UIStateSchema,
  SystemModeSchema,
  MetabolismSchema,
  UpdateUIActionSchema,
  SystemOpActionSchema,
  NavigateActionSchema,
  AgentActionSchema,
} from '@/schemas/vdom-schema';

export type {
  UIComponent,
  UIState,
  AgentAction,
} from '@/schemas/vdom-schema';
