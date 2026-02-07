/**
 * Tests for RefRegistry - Spatial registry for Ref tag positions
 */

import { describe, it, expect, beforeEach } from "vitest";
import { RefRegistry, RefRect } from "../ref-registry";

describe("RefRegistry", () => {
  let registry: RefRegistry;

  beforeEach(() => {
    registry = new RefRegistry();
  });

  describe("Basic CRUD Operations", () => {
    it("should register a ref", () => {
      const rect: RefRect = { id: "ref1", x: 0, y: 0, width: 10, height: 5 };
      registry.register("ref1", rect);

      const result = registry.get("ref1");
      expect(result).toBeDefined();
      expect(result?.id).toBe("ref1");
      expect(result?.x).toBe(0);
      expect(result?.y).toBe(0);
      expect(result?.width).toBe(10);
      expect(result?.height).toBe(5);
    });

    it("should get undefined for non-existent ref", () => {
      const result = registry.get("nonexistent");
      expect(result).toBeUndefined();
    });

    it("should get all registered refs", () => {
      registry.register("ref1", { id: "ref1", x: 0, y: 0, width: 5, height: 5 });
      registry.register("ref2", { id: "ref2", x: 10, y: 10, width: 5, height: 5 });
      registry.register("ref3", { id: "ref3", x: 20, y: 20, width: 5, height: 5 });

      const all = registry.getAll();
      expect(all).toHaveLength(3);
      expect(all.map((r) => r.id)).toEqual(["ref1", "ref2", "ref3"]);
    });

    it("should return empty array when no refs registered", () => {
      const all = registry.getAll();
      expect(all).toEqual([]);
    });

    it("should clear all refs", () => {
      registry.register("ref1", { id: "ref1", x: 0, y: 0, width: 5, height: 5 });
      registry.register("ref2", { id: "ref2", x: 10, y: 10, width: 5, height: 5 });

      registry.clear();

      expect(registry.get("ref1")).toBeUndefined();
      expect(registry.get("ref2")).toBeUndefined();
      expect(registry.getAll()).toHaveLength(0);
    });

    it("should update existing ref when registering with same ID", () => {
      registry.register("ref1", { id: "ref1", x: 0, y: 0, width: 5, height: 5 });
      registry.register("ref1", { id: "ref1", x: 10, y: 10, width: 10, height: 10 });

      const result = registry.get("ref1");
      expect(result?.x).toBe(10);
      expect(result?.y).toBe(10);
      expect(result?.width).toBe(10);
      expect(result?.height).toBe(10);
    });

    it("should maintain only one entry when same ID is registered twice", () => {
      registry.register("ref1", { id: "ref1", x: 0, y: 0, width: 5, height: 5 });
      registry.register("ref1", { id: "ref1", x: 10, y: 10, width: 10, height: 10 });

      const all = registry.getAll();
      expect(all).toHaveLength(1);
    });
  });

  describe("contains() - Point-in-rect checking", () => {
    beforeEach(() => {
      // Register a 10x5 ref at position (5, 3)
      registry.register("box", { id: "box", x: 5, y: 3, width: 10, height: 5 });
    });

    it("should return true for point inside the ref", () => {
      expect(registry.contains("box", 7, 4)).toBe(true);
      expect(registry.contains("box", 5, 3)).toBe(true); // top-left corner
      expect(registry.contains("box", 14, 7)).toBe(true); // bottom-right corner (exclusive)
    });

    it("should return true for point on left edge", () => {
      expect(registry.contains("box", 5, 5)).toBe(true);
    });

    it("should return true for point on top edge", () => {
      expect(registry.contains("box", 7, 3)).toBe(true);
    });

    it("should return false for point on right edge (exclusive)", () => {
      // x = 15 is at x + width, which is outside (exclusive upper bound)
      expect(registry.contains("box", 15, 5)).toBe(false);
    });

    it("should return false for point on bottom edge (exclusive)", () => {
      // y = 8 is at y + height, which is outside (exclusive upper bound)
      expect(registry.contains("box", 7, 8)).toBe(false);
    });

    it("should return false for point outside the ref", () => {
      expect(registry.contains("box", 0, 0)).toBe(false);
      expect(registry.contains("box", 100, 100)).toBe(false);
    });

    it("should return false for non-existent ref", () => {
      expect(registry.contains("nonexistent", 7, 4)).toBe(false);
    });

    it("should handle negative coordinates", () => {
      // Ref can extend into negative space
      registry.register("neg", { id: "neg", x: -5, y: -5, width: 10, height: 10 });

      expect(registry.contains("neg", -3, -3)).toBe(true);
      expect(registry.contains("neg", 0, 0)).toBe(true);
      expect(registry.contains("neg", -10, -10)).toBe(false);
    });

    it("should handle coordinates beyond 30x20 boundary", () => {
      // Refs can extend beyond terminal boundaries
      registry.register("large", { id: "large", x: 25, y: 15, width: 20, height: 15 });

      expect(registry.contains("large", 30, 20)).toBe(true);
      expect(registry.contains("large", 40, 25)).toBe(true);
      expect(registry.contains("large", 45, 30)).toBe(false);
    });
  });

  describe("resolveAt() - Coordinate resolution", () => {
    it("should resolve ref at given coordinates", () => {
      registry.register("ref1", { id: "ref1", x: 0, y: 0, width: 10, height: 10 });

      const result = registry.resolveAt(5, 5);
      expect(result?.id).toBe("ref1");
    });

    it("should return undefined when no ref at coordinates", () => {
      registry.register("ref1", { id: "ref1", x: 0, y: 0, width: 10, height: 10 });

      const result = registry.resolveAt(20, 20);
      expect(result).toBeUndefined();
    });

    it("should return undefined when registry is empty", () => {
      const result = registry.resolveAt(5, 5);
      expect(result).toBeUndefined();
    });

    it("should resolve ref at corner coordinates", () => {
      registry.register("ref1", { id: "ref1", x: 5, y: 5, width: 10, height: 10 });

      // Top-left corner (inclusive)
      expect(registry.resolveAt(5, 5)?.id).toBe("ref1");

      // Bottom-right corner (exclusive, so last inside is at 14, 14)
      expect(registry.resolveAt(14, 14)?.id).toBe("ref1");

      // Just outside bottom-right corner
      expect(registry.resolveAt(15, 15)).toBeUndefined();
    });

    it("should handle negative coordinates", () => {
      registry.register("neg", { id: "neg", x: -10, y: -10, width: 15, height: 15 });

      expect(registry.resolveAt(-5, -5)?.id).toBe("neg");
      expect(registry.resolveAt(0, 0)?.id).toBe("neg");
      expect(registry.resolveAt(-15, -15)).toBeUndefined();
    });

    it("should handle coordinates beyond 30x20 boundary", () => {
      registry.register("large", { id: "large", x: 25, y: 15, width: 20, height: 20 });

      expect(registry.resolveAt(30, 25)?.id).toBe("large");
      expect(registry.resolveAt(44, 34)?.id).toBe("large");
      expect(registry.resolveAt(45, 35)).toBeUndefined();
    });
  });

  describe("Z-index handling (overlapping refs)", () => {
    it("should return later registered ref when overlapping", () => {
      // Register first ref
      registry.register("bottom", { id: "bottom", x: 0, y: 0, width: 10, height: 10 });
      // Register second ref overlapping the first
      registry.register("top", { id: "top", x: 5, y: 5, width: 10, height: 10 });

      // Point (7, 7) is in both refs
      const result = registry.resolveAt(7, 7);
      expect(result?.id).toBe("top");
    });

    it("should return first ref in non-overlapping area", () => {
      registry.register("left", { id: "left", x: 0, y: 0, width: 5, height: 10 });
      registry.register("right", { id: "right", x: 5, y: 0, width: 5, height: 10 });

      expect(registry.resolveAt(2, 5)?.id).toBe("left");
      expect(registry.resolveAt(7, 5)?.id).toBe("right");
    });

    it("should handle multiple overlapping refs with correct z-order", () => {
      // Stack three refs
      registry.register("bottom", { id: "bottom", x: 0, y: 0, width: 15, height: 15 });
      registry.register("middle", { id: "middle", x: 0, y: 0, width: 15, height: 15 });
      registry.register("top", { id: "top", x: 0, y: 0, width: 15, height: 15 });

      const result = registry.resolveAt(7, 7);
      expect(result?.id).toBe("top");
    });

    it("should update z-index when re-registering same ID", () => {
      registry.register("ref1", { id: "ref1", x: 0, y: 0, width: 10, height: 10 });
      registry.register("ref2", { id: "ref2", x: 0, y: 0, width: 10, height: 10 });

      // Initially ref2 is on top
      expect(registry.resolveAt(5, 5)?.id).toBe("ref2");

      // Re-register ref1 - it should now be on top
      registry.register("ref1", { id: "ref1", x: 0, y: 0, width: 10, height: 10 });
      expect(registry.resolveAt(5, 5)?.id).toBe("ref1");
    });

    it("should handle partial overlaps correctly", () => {
      // ref1 covers left side
      registry.register("left", { id: "left", x: 0, y: 0, width: 10, height: 20 });
      // ref2 covers top side, overlapping left
      registry.register("top", { id: "top", x: 5, y: 0, width: 15, height: 10 });

      // In overlap area (5-9, 0-9)
      expect(registry.resolveAt(7, 5)?.id).toBe("top");

      // In left-only area (0-4, 0-19)
      expect(registry.resolveAt(2, 15)?.id).toBe("left");

      // In top-only area (10-19, 0-9)
      expect(registry.resolveAt(15, 5)?.id).toBe("top");

      // In neither area
      expect(registry.resolveAt(15, 15)).toBeUndefined();
    });

    it("should handle complex overlapping scenario", () => {
      // Create a complex overlap pattern
      registry.register("base", { id: "base", x: 0, y: 0, width: 30, height: 20 });
      registry.register("overlay1", { id: "overlay1", x: 5, y: 5, width: 20, height: 10 });
      registry.register("overlay2", { id: "overlay2", x: 10, y: 7, width: 10, height: 6 });

      // Outside all
      expect(registry.resolveAt(29, 19)?.id).toBe("base");

      // In base only
      expect(registry.resolveAt(2, 2)?.id).toBe("base");

      // In base + overlay1
      expect(registry.resolveAt(7, 7)?.id).toBe("overlay1");

      // In all three (overlay2 is top)
      expect(registry.resolveAt(12, 9)?.id).toBe("overlay2");
    });
  });

  describe("Edge cases and boundary conditions", () => {
    it("should handle zero-width ref", () => {
      registry.register("zero", { id: "zero", x: 5, y: 5, width: 0, height: 5 });

      expect(registry.contains("zero", 5, 7)).toBe(false);
      expect(registry.resolveAt(5, 7)).toBeUndefined();
    });

    it("should handle zero-height ref", () => {
      registry.register("zero", { id: "zero", x: 5, y: 5, width: 5, height: 0 });

      expect(registry.contains("zero", 7, 5)).toBe(false);
      expect(registry.resolveAt(7, 5)).toBeUndefined();
    });

    it("should handle single-cell ref (1x1)", () => {
      registry.register("single", { id: "single", x: 10, y: 10, width: 1, height: 1 });

      expect(registry.contains("single", 10, 10)).toBe(true);
      expect(registry.contains("single", 11, 10)).toBe(false);
      expect(registry.contains("single", 10, 11)).toBe(false);
      expect(registry.resolveAt(10, 10)?.id).toBe("single");
    });

    it("should handle very large coordinates", () => {
      registry.register("far", { id: "far", x: 1000, y: 1000, width: 100, height: 100 });

      expect(registry.contains("far", 1050, 1050)).toBe(true);
      expect(registry.resolveAt(1050, 1050)?.id).toBe("far");
    });

    it("should handle many refs efficiently", () => {
      // Register 1000 refs
      for (let i = 0; i < 1000; i++) {
        registry.register(`ref${i}`, {
          id: `ref${i}`,
          x: i % 30,
          y: Math.floor(i / 30) % 20,
          width: 1,
          height: 1,
        });
      }

      expect(registry.getAll()).toHaveLength(1000);
      // ref0 is at (0,0), but ref600 is also at (0,0) and registered later
      // 600 % 30 = 0, floor(600/30) % 20 = 20 % 20 = 0
      expect(registry.resolveAt(0, 0)?.id).toBe("ref600");
      // ref599 is at (29, 19) and is the last one at that position
      // 599 % 30 = 29, floor(599/30) % 20 = 19 % 20 = 19
      expect(registry.resolveAt(29, 19)?.id).toBe("ref599");
    });

    it("should handle refs with same coordinates but different IDs", () => {
      registry.register("ref1", { id: "ref1", x: 5, y: 5, width: 5, height: 5 });
      registry.register("ref2", { id: "ref2", x: 5, y: 5, width: 5, height: 5 });

      // Both refs exist
      expect(registry.get("ref1")).toBeDefined();
      expect(registry.get("ref2")).toBeDefined();

      // Later one wins on resolve
      expect(registry.resolveAt(7, 7)?.id).toBe("ref2");
    });
  });

  describe("Rect ID override behavior", () => {
    it("should use the ID parameter over rect.id", () => {
      // Pass different ID than what's in rect
      registry.register("override", { id: "original", x: 0, y: 0, width: 5, height: 5 });

      const result = registry.get("override");
      expect(result?.id).toBe("override");
      expect(registry.get("original")).toBeUndefined();
    });
  });
});
