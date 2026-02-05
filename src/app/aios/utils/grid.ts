import { isWideChar } from '@/lib/char-utils';

export interface GridCell {
  char: string;
  row: number;
  col: number;
  span: number;
  key: string;
}

/**
 * Create grid cells from content for terminal display
 */
export function createGridCells(
  content: string,
  width: number,
  height: number
): GridCell[] {
  const lines = content.split('\n');
  const cells: GridCell[] = [];

  for (let row = 0; row < height; row++) {
    const line = lines[row] ?? '';
    let col = 0;

    for (const char of line) {
      if (col >= width) break;
      const span = isWideChar(char) ? 2 : 1;
      if (col + span > width) break;

      cells.push({ char, row, col, span, key: `${row}-${col}` });
      col += span;
    }

    while (col < width) {
      cells.push({ char: ' ', row, col, span: 1, key: `${row}-${col}` });
      col++;
    }
  }

  return cells;
}
