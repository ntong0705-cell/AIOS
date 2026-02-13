/**
 * Causal Event System for Slot-based Interactions
 *
 * This module provides the infrastructure for tracking and handling user interactions
 * with TML Ref elements (Slots). It supports coordinate-based hit testing, event
 * creation, and feedback formatting for Agent consumption.
 */

import type { RefRegistry, RefRect } from './ref-registry';

// ==========================================
// Type Definitions
// ==========================================

/**
 * Types of causal events that can occur on a Slot
 */
export type CausalEventType = 'focus' | 'blur' | 'click' | 'hover' | 'active';

/**
 * Represents a user interaction event with a Slot
 */
export interface CausalEvent {
  /** Slot ID that received the event */
  id: string;
  /** Type of interaction */
  type: CausalEventType;
  /** Unix timestamp when the event occurred */
  timestamp: number;
  /** Optional coordinates where the event occurred */
  coordinates?: { x: number; y: number };
  /** Optional metadata for additional context */
  meta?: Record<string, unknown>;
}

/**
 * Feedback structure containing event context for Agent consumption
 */
export interface CausalFeedback {
  /** The causal event that occurred */
  event: CausalEvent;
  /** Screen state (ANSI snapshot) at the time of the event */
  snapshot: string;
  /** Session identifier */
  sessionId: string;
  /** Current turn count in the conversation */
  turnCount: number;
}

// ==========================================
// Event Factory
// ==========================================

/**
 * Creates a new CausalEvent with the specified properties
 *
 * @param id - Slot ID that received the event
 * @param type - Type of interaction
 * @param coordinates - Optional coordinates where the event occurred
 * @param meta - Optional metadata for additional context
 * @returns A new CausalEvent object
 *
 * @example
 * ```typescript
 * const event = createCausalEvent('button-1', 'click', { x: 10, y: 5 });
 * ```
 */
export function createCausalEvent(
  id: string,
  type: CausalEventType,
  coordinates?: { x: number; y: number },
  meta?: Record<string, unknown>
): CausalEvent {
  return {
    id,
    type,
    timestamp: Date.now(),
    coordinates,
    meta,
  };
}

// ==========================================
// Coordinate Resolution
// ==========================================

/**
 * Resolves screen coordinates to a Slot ID using the RefRegistry
 *
 * Performs hit testing against all registered Ref rectangles and returns
 * the top-most (most recently registered) Slot ID at the given coordinates.
 *
 * @param x - X coordinate (column)
 * @param y - Y coordinate (row)
 * @param registry - RefRegistry containing registered Slots
 * @returns The Slot ID at the coordinates, or null if no Slot is found
 *
 * @example
 * ```typescript
 * const slotId = resolveCoordinateToSlot(10, 5, registry);
 * if (slotId) {
 *   const event = createCausalEvent(slotId, 'click', { x: 10, y: 5 });
 * }
 * ```
 */
export function resolveCoordinateToSlot(
  x: number,
  y: number,
  registry: RefRegistry
): string | null {
  const rect = registry.resolveAt(x, y);
  return rect?.id ?? null;
}

/**
 * Batch resolve multiple coordinates to Slot IDs
 *
 * Useful for handling multi-touch or drag operations where multiple
 * points need to be resolved efficiently.
 *
 * @param coordinates - Array of coordinates to resolve
 * @param registry - RefRegistry containing registered Slots
 * @returns Array of Slot IDs (null for coordinates with no Slot)
 */
export function resolveCoordinatesToSlots(
  coordinates: Array<{ x: number; y: number }>,
  registry: RefRegistry
): Array<string | null> {
  return coordinates.map(({ x, y }) => resolveCoordinateToSlot(x, y, registry));
}

// ==========================================
// Feedback Formatting
// ==========================================

/**
 * Formats CausalFeedback as a string for Agent consumption
 *
 * Uses a simplified @action {id} format to minimize Agent attention drift.
 *
 * @param feedback - The CausalFeedback to format
 * @returns Formatted string for Agent consumption
 *
 * @example
 * ```typescript
 * const feedback: CausalFeedback = {
 *   event: createCausalEvent('btn-submit', 'click'),
 *   ...
 * };
 * const formatted = formatCausalFeedback(feedback);
 * // Output: @click btn-submit
 * ```
 */
export function formatCausalFeedback(feedback: CausalFeedback): string {
  const { event } = feedback;
  return `@${event.type} ${event.id}`;
}

/**
 * Formats a CausalEvent as a compact string for logging
 *
 * @param event - The CausalEvent to format
 * @returns Compact string representation
 */
export function formatCausalEventLog(event: CausalEvent): string {
  const coordStr = event.coordinates
    ? `@(${event.coordinates.x},${event.coordinates.y})`
    : '';
  return `[${event.type}] ${event.id}${coordStr} ts=${event.timestamp}`;
}

// ==========================================
// Event Validation
// ==========================================

/**
 * Validates if an object is a valid CausalEvent
 *
 * @param obj - Object to validate
 * @returns True if the object is a valid CausalEvent
 */
export function isValidCausalEvent(obj: unknown): obj is CausalEvent {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }

  const event = obj as CausalEvent;

  // Check required fields
  if (typeof event.id !== 'string' || event.id.length === 0) {
    return false;
  }

  const validTypes: CausalEventType[] = ['focus', 'blur', 'click', 'hover', 'active'];
  if (!validTypes.includes(event.type)) {
    return false;
  }

  if (typeof event.timestamp !== 'number' || event.timestamp <= 0) {
    return false;
  }

  // Validate coordinates if present
  if (event.coordinates !== undefined) {
    if (
      typeof event.coordinates.x !== 'number' ||
      typeof event.coordinates.y !== 'number'
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Validates if an object is a valid CausalFeedback
 *
 * @param obj - Object to validate
 * @returns True if the object is a valid CausalFeedback
 */
export function isValidCausalFeedback(obj: unknown): obj is CausalFeedback {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }

  const feedback = obj as CausalFeedback;

  if (!isValidCausalEvent(feedback.event)) {
    return false;
  }

  if (typeof feedback.snapshot !== 'string') {
    return false;
  }

  if (typeof feedback.sessionId !== 'string' || feedback.sessionId.length === 0) {
    return false;
  }

  if (typeof feedback.turnCount !== 'number' || feedback.turnCount < 0) {
    return false;
  }

  return true;
}

// ==========================================
// Event History Management
// ==========================================

/**
 * Simple in-memory event history tracker
 */
export class CausalEventHistory {
  private events: CausalEvent[] = [];
  private maxSize: number;

  constructor(maxSize: number = 100) {
    this.maxSize = maxSize;
  }

  /**
   * Add an event to the history
   */
  add(event: CausalEvent): void {
    this.events.push(event);

    // Trim to max size
    if (this.events.length > this.maxSize) {
      this.events = this.events.slice(-this.maxSize);
    }
  }

  /**
   * Get all events in the history
   */
  getAll(): CausalEvent[] {
    return [...this.events];
  }

  /**
   * Get events for a specific Slot ID
   */
  getBySlotId(slotId: string): CausalEvent[] {
    return this.events.filter(e => e.id === slotId);
  }

  /**
   * Get events of a specific type
   */
  getByType(type: CausalEventType): CausalEvent[] {
    return this.events.filter(e => e.type === type);
  }

  /**
   * Get events within a time range
   */
  getByTimeRange(startTime: number, endTime: number): CausalEvent[] {
    return this.events.filter(e => e.timestamp >= startTime && e.timestamp <= endTime);
  }

  /**
   * Get the most recent event
   */
  getLast(): CausalEvent | undefined {
    return this.events[this.events.length - 1];
  }

  /**
   * Clear all events
   */
  clear(): void {
    this.events = [];
  }

  /**
   * Get the number of events in history
   */
  get size(): number {
    return this.events.length;
  }
}

// ==========================================
// Event Sequence Detection
// ==========================================

/**
 * Detects if a sequence of events constitutes a "double-click"
 *
 * @param events - Array of events to analyze (typically from history)
 * @param slotId - Slot ID to check for double-click
 * @param maxInterval - Maximum milliseconds between clicks (default: 500)
 * @returns True if a double-click was detected
 */
export function detectDoubleClick(
  events: CausalEvent[],
  slotId: string,
  maxInterval: number = 500
): boolean {
  const slotClicks = events.filter(
    e => e.id === slotId && e.type === 'click'
  );

  if (slotClicks.length < 2) {
    return false;
  }

  // Check the two most recent clicks
  const lastClick = slotClicks[slotClicks.length - 1];
  const prevClick = slotClicks[slotClicks.length - 2];

  return lastClick.timestamp - prevClick.timestamp <= maxInterval;
}

/**
 * Detects if a hover event should be considered a "long hover"
 *
 * @param hoverStart - The hover event that started the interaction
 * @param duration - Current hover duration in milliseconds
 * @param threshold - Threshold for long hover (default: 1000ms)
 * @returns True if the hover exceeds the threshold
 */
export function isLongHover(
  hoverStart: CausalEvent,
  duration: number,
  threshold: number = 1000
): boolean {
  return duration >= threshold;
}

// ==========================================
// Re-export RefRegistry types for convenience
// ==========================================

export type { RefRegistry, RefRect } from './ref-registry';
