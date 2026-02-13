/**
 * RefRegistry - Spatial registry for tracking Ref tag positions in TML rendering
 *
 * This module provides a registry system to track the spatial location of Ref
 * elements during TML (Terminal Markup Language) rendering. It supports:
 * - O(1) lookup by ID using Map
 * - Coordinate-based hit testing with resolveAt
 * - Z-index handling (later registered refs take precedence)
 */

/**
 * Represents the rectangular bounds of a Ref element
 */
export interface RefRect {
  /** Unique identifier for the ref */
  id: string;
  /** X coordinate (column) of the top-left corner */
  x: number;
  /** Y coordinate (row) of the top-left corner */
  y: number;
  /** Width in columns */
  width: number;
  /** Height in rows */
  height: number;
}

/**
 * Extended rectangle for Slot elements with interaction metadata
 * Includes type (click/focus/hover) and optional meta data
 */
export interface SlotRect extends RefRect {
  /** Interaction type for the slot */
  type: string;
  /** Optional metadata for the slot */
  meta?: Record<string, unknown>;
}

/**
 * Registry for tracking Ref spatial positions
 *
 * Uses a Map for O(1) ID-based lookups and maintains insertion order
 * for proper z-index handling during hit testing.
 */
export class RefRegistry {
  // Using Map to store refs - provides O(1) lookup by ID
  // Map maintains insertion order, which we use for z-index resolution
  private refs: Map<string, RefRect> = new Map();

  /**
   * Register a Ref's rectangular area
   * If a ref with the same ID already exists, it will be replaced
   * and the new one will be treated as being on top (higher z-index)
   *
   * @param id - Unique identifier for the ref
   * @param rect - Rectangle defining the ref's bounds (can include Slot-specific properties)
   */
  register(id: string, rect: RefRect | SlotRect): void {
    // Ensure the rect has the correct id
    const rectWithId: RefRect = { ...rect, id };

    // If ref already exists, delete it first to move it to the end (top z-index)
    // Map maintains insertion order, so re-inserting moves it to top
    if (this.refs.has(id)) {
      this.refs.delete(id);
    }

    this.refs.set(id, rectWithId);
  }

  /**
   * Get a Ref by its ID
   *
   * @param id - The ref ID to look up
   * @returns The RefRect if found, undefined otherwise
   */
  get(id: string): RefRect | undefined {
    return this.refs.get(id);
  }

  /**
   * Get all registered refs
   *
   * @returns Array of all RefRects in registration order (oldest first)
   */
  getAll(): RefRect[] {
    return Array.from(this.refs.values());
  }

  /**
   * Clear all registered refs
   */
  clear(): void {
    this.refs.clear();
  }

  /**
   * Check if a point (x, y) is contained within a specific ref
   *
   * Points on the edge are considered inside (inclusive bounds).
   * Refs can extend beyond the 30x20 terminal boundary - this method
   * correctly handles any coordinates.
   *
   * @param id - The ref ID to check
   * @param x - X coordinate (column)
   * @param y - Y coordinate (row)
   * @returns true if the point is inside the ref's bounds
   */
  contains(id: string, x: number, y: number): boolean {
    const rect = this.refs.get(id);
    if (!rect) {
      return false;
    }

    return (
      x >= rect.x &&
      x < rect.x + rect.width &&
      y >= rect.y &&
      y < rect.y + rect.height
    );
  }

  /**
   * Resolve which ref contains the given coordinates
   *
   * When multiple refs overlap at the given point, returns the one
   * that was registered most recently (highest z-index).
   *
   * Uses inclusive lower bounds and exclusive upper bounds:
   * - Point (x, y) is inside if: x >= rect.x && x < rect.x + rect.width
   * - Point (x, y) is inside if: y >= rect.y && y < rect.y + rect.height
   *
   * @param x - X coordinate (column)
   * @param y - Y coordinate (row)
   * @returns The top-most RefRect at the given coordinates, or undefined if none
   */
  resolveAt(x: number, y: number): RefRect | undefined {
    // Iterate in reverse to find the most recently registered (top-most) ref first
    const allRefs = this.getAll();

    for (let i = allRefs.length - 1; i >= 0; i--) {
      const rect = allRefs[i];
      if (
        x >= rect.x &&
        x < rect.x + rect.width &&
        y >= rect.y &&
        y < rect.y + rect.height
      ) {
        return rect;
      }
    }

    return undefined;
  }
}
