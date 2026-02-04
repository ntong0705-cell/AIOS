import { isWideChar } from "@/lib/char-utils";
import { PHYSICS_CONSTANTS } from "./constants";

export class VRAM {
  private buffer: string[][];
  private width: number;
  private height: number;

  constructor() {
    this.width = PHYSICS_CONSTANTS.VRAM.WIDTH;
    this.height = PHYSICS_CONSTANTS.VRAM.HEIGHT;
    this.buffer = this.createEmptyBuffer();
  }

  private createEmptyBuffer(): string[][] {
    return Array(this.height).fill(null).map(() => 
      Array(this.width).fill(' ')
    );
  }

  public clear() {
    this.buffer = this.createEmptyBuffer();
  }

  /**
   * Projects content onto the VRAM.
   * STRICTLY enforces the 30x20 limit.
   * Any content overflowing width is truncated.
   * Any content overflowing height is ignored.
   */
  public project(content: string): void {
    this.clear();
    const lines = content.split('\n');
    
    for (let r = 0; r < lines.length; r++) {
      if (r >= this.height) break;

      let c = 0;
      const line = lines[r];
      
      for (const char of line) {
        if (c >= this.width) break;

        const width = isWideChar(char) ? 2 : 1;
        
        if (c + width <= this.width) {
          this.buffer[r][c] = char;
          if (width === 2) {
            this.buffer[r][c+1] = '';
          }
          c += width;
        } else {
          break;
        }
      }
    }
  }

  public getSnapshot(): string {
    return this.buffer.map(row => row.join('')).join('\n');
  }
  
  public getBuffer(): string[][] {
      return this.buffer;
  }
}