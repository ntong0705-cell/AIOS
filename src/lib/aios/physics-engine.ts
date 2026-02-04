export interface Cell {
  char: string;
  metadata?: {
    id?: string; // For Ref-Map (@ID)
    layer?: number; // For future z-indexing
  };
}

export interface GridDimensions {
  width: number;
  height: number;
}

export const PHYSICAL_LAWS = {
  GRID: { width: 30, height: 20 } as GridDimensions,
  // Cost per atomic operation (metabolic cost)
  COSTS: {
    WRITE_CHAR: 1,
    OVERFLOW: 5, // Penalty for trying to write out of bounds
  },
};

export class PhysicsKernel {
  private grid: Cell[][];
  private width: number;
  private height: number;
  private opsCounter: number = 0;
  private opLimit: number = -1; // -1 = Unlimited

  constructor() {
    this.width = PHYSICAL_LAWS.GRID.width;
    this.height = PHYSICAL_LAWS.GRID.height;
    this.grid = this.createEmptyGrid();
  }

  // --- SAFETY ---
  public setOpLimit(limit: number) {
      this.opLimit = limit;
  }

  public resetOpLimit() {
      this.opLimit = -1;
  }

  private checkOpLimit() {
      if (this.opLimit > 0 && this.opsCounter >= this.opLimit) {
          throw new Error("METABOLIC_CRITICAL: Op limit exceeded (Infinite Loop Protection)");
      }
  }

  private createEmptyGrid(): Cell[][] {
    return Array.from({ length: this.height }, () =>
      Array.from({ length: this.width }, () => ({ char: " " }))
    );
  }

  /**
   * ATOMIC OPERATION: write_char
   * The only way to change the universe state in Stone Age.
   * Returns operation cost.
   */
  public writeCell(x: number, y: number, char: string, id?: string): number {
    this.opsCounter++; // Entropy always increases, even on failure
    this.checkOpLimit();

    // 1. Enforce Physics (Bounds Check)
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
      // Hard Clip - Energy wasted
      return PHYSICAL_LAWS.COSTS.OVERFLOW;
    }

    // 2. Enforce Physics (Single Char limit for now, wide chars handled by renderer usually,
    // but here we store string. TerminalScreen handles visual span).
    // For "Physics", a cell holds a value.
    this.grid[y][x] = {
      char: char[0] || " ", // Take first char only if string is longer
      metadata: id ? { id } : undefined,
    };

    return PHYSICAL_LAWS.COSTS.WRITE_CHAR;
  }

  /**
   * Generates the string representation for TerminalScreen
   */
  public render(): string {
    return this.grid.map((row) => row.map((c) => c.char).join("")).join("\n");
  }

  /**
   * Generates a semantic snapshot for the Agent (The "Eye")
   * This represents what the agent "sees" via the Detector.
   */
  public getSnapshot(): string {
    // In Stone Age, this might just be the raw grid.
    // In later ages, this returns objects: "Box @1 at (5,5)"
    return this.render();
  }

  public clear(): void {
    this.grid = this.createEmptyGrid();
    // opsCounter is NOT reset, as entropy always increases over system uptime
    // or maybe per-generation it resets?
    // Let's keep total system entropy monotonic for now.
  }

  public getStats() {
    return {
      ops: this.opsCounter,
      dimensions: { w: this.width, h: this.height },
    };
  }
}
