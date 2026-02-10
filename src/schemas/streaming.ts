/**
 * AIOS Streaming Types
 *
 * Re-exports streaming type definitions from the kernel streaming module.
 * Provides a convenient schema-level access point for streaming types.
 */

export type {
  StreamEventType,
  BaseStreamEvent,
  StreamEvent,
  StreamFrame,
  StreamFrameType,
  StreamingInput,
  StreamingOptions,
} from '@/services/kernel/streaming/types';
