/**
 * VDOM Schema - Backward Compatibility Re-exports
 *
 * This file now re-exports from validation/tml.ts.
 * All original imports continue to work.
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
} from './validation/tml';

export type {
  UIComponent,
  UIState,
  AgentAction,
} from './validation/tml';
