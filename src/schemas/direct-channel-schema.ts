/**
 * Direct Channel Schema - Backward Compatibility Re-exports
 *
 * This file now re-exports from validation/direct-channel.ts.
 * All original imports continue to work.
 */

export {
  DirectChannelMethodSchema,
  DirectChannelRequestSchema,
  DirectChannelResponseSchema,
} from './validation/direct-channel';

export type {
  DirectChannelRequest,
  DirectChannelResponse,
} from './validation/direct-channel';
