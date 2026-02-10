/**
 * AIOS Validation Schemas - Barrel Export
 *
 * Centralized Zod validation schemas for the AIOS protocol.
 */

// TML / VDOM validation schemas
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
  UpdateUIActionSchema,
  SystemOpActionSchema,
  NavigateActionSchema,
  AgentActionSchema,
  SystemModeSchema,
  MetabolismSchema,
} from './tml';

export type {
  UIComponent,
  UIState,
  AgentAction,
} from './tml';

// Direct Channel validation schemas
export {
  DirectChannelMethodSchema,
  DirectChannelRequestSchema,
  DirectChannelResponseSchema,
} from './direct-channel';

export type {
  DirectChannelRequest,
  DirectChannelResponse,
} from './direct-channel';
