/**
 * Direct Channel Protocol Schemas
 *
 * Re-export shim: All schemas now live in @/schemas/direct-channel-schema
 * This file maintains backward compatibility during migration.
 */
export {
  DirectChannelMethodSchema,
  DirectChannelRequestSchema,
  DirectChannelResponseSchema,
} from '@/schemas/direct-channel-schema';

export type {
  DirectChannelRequest,
  DirectChannelResponse,
} from '@/schemas/direct-channel-schema';
