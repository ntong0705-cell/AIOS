'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { isWideChar } from '@/lib/char-utils';
import { TERMINAL_FONT_FAMILY } from '@/lib/constants';

export interface Coordinate {
  r: number;
  c: number;
}

interface TerminalScreenProps {
  content: string;
  width?: number;
  height?: number;
  className?: string;
  onSelectionChange?: (coord: Coordinate | null) => void;
  // Debug Props
  showGrid?: boolean;
  onCellHover?: (
    cell: { char: string; r: number; c: number; span: number } | null
  ) => void;
}

interface GridCell {
  char: string;
  row: number;
  col: number;
  span: number;
  key: string;
}

function createGridCells(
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

function getSelectionBounds(start: Coordinate, end: Coordinate) {
  return {
    minRow: Math.min(start.r, end.r),
    maxRow: Math.max(start.r, end.r),
    minCol: Math.min(start.c, end.c),
    maxCol: Math.max(start.c, end.c),
  };
}

export const TerminalScreen = React.memo(function TerminalScreen({
  content,
  width = 80,
  height = 25,
  className,
  onSelectionChange,
  showGrid = false,
  onCellHover,
}: TerminalScreenProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [selectionStart, setSelectionStart] = useState<Coordinate | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<Coordinate | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [isTerminalActive, setIsTerminalActive] = useState(false);

  const cells = useMemo(
    () => createGridCells(content, width, height),
    [content, width, height]
  );

  const selectionBounds = useMemo(() => {
    if (!selectionStart || !selectionEnd) return null;
    return getSelectionBounds(selectionStart, selectionEnd);
  }, [selectionStart, selectionEnd]);

  const handleMouseDown = useCallback(
    (r: number, c: number) => {
      setIsTerminalActive(true);
      const coord = { r, c };
      setSelectionStart(coord);
      setSelectionEnd(coord);
      setIsSelecting(true);
      onSelectionChange?.(coord);
    },
    [onSelectionChange]
  );

  const handleMouseEnter = useCallback(
    (r: number, c: number) => {
      if (isSelecting) {
        const coord = { r, c };
        setSelectionEnd(coord);
        onSelectionChange?.(coord);
      }
    },
    [isSelecting, onSelectionChange]
  );

  const handleMouseUp = useCallback(() => {
    setIsSelecting(false);
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (isSelecting) {
      setIsSelecting(false);
    }
  }, [isSelecting]);

  const clearSelection = useCallback(() => {
    setSelectionStart(null);
    setSelectionEnd(null);
    setIsSelecting(false);
    onSelectionChange?.(null);
  }, [onSelectionChange]);

  const isSelected = useCallback(
    (r: number, c: number) => {
      if (!selectionBounds) return false;
      const { minRow, maxRow, minCol, maxCol } = selectionBounds;
      return r >= minRow && r <= maxRow && c >= minCol && c <= maxCol;
    },
    [selectionBounds]
  );

  useEffect(() => {
    const handleCopy = (e: ClipboardEvent) => {
      if (!selectionBounds || !isTerminalActive) return;

      const { minRow, maxRow, minCol, maxCol } = selectionBounds;
      let text = '';

      for (let r = minRow; r <= maxRow; r++) {
        const rowCells = cells
          .filter(
            (cell) =>
              cell.row === r &&
              cell.col >= minCol &&
              cell.col + cell.span - 1 <= maxCol
          )
          .sort((a, b) => a.col - b.col);

        let rowText = '';
        let visualCol = minCol;

        for (const cell of rowCells) {
          if (cell.col > visualCol) {
            rowText += ' '.repeat(cell.col - visualCol);
          }
          rowText += cell.char;
          visualCol = cell.col + cell.span;
        }

        text += rowText + '\n';
      }

      e.clipboardData?.setData('text/plain', text);
      e.preventDefault();
    };

    document.addEventListener('copy', handleCopy);
    return () => document.removeEventListener('copy', handleCopy);
  }, [selectionBounds, cells, isTerminalActive]);

  useEffect(() => {
    const handleDocumentMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (containerRef.current?.contains(target)) return;
      setIsTerminalActive(false);
      clearSelection();
    };

    document.addEventListener('mousedown', handleDocumentMouseDown);
    return () =>
      document.removeEventListener('mousedown', handleDocumentMouseDown);
  }, [clearSelection]);

  const gridStyle = useMemo(
    () => ({
      gridTemplateColumns: `repeat(${width}, 1ch)`,
      gridTemplateRows: `repeat(${height}, 2ch)`,
      fontFamily: TERMINAL_FONT_FAMILY,
      fontSize: '16px',
      lineHeight: '2ch',
    }),
    [width, height]
  );

  return (
    <div
      className={cn(
        'bg-white text-[#002451] inline-grid select-none cursor-default border-2 border-[#002451] relative',
        className
      )}
      style={gridStyle}
      ref={containerRef}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        handleMouseLeave();
        onCellHover?.(null);
      }}
    >
      {/* Grid Overlay Layer */}
      {showGrid && (
        <div
          className="absolute inset-0 pointer-events-none grid"
          style={{
            gridTemplateColumns: `repeat(${width}, 1ch)`,
            gridTemplateRows: `repeat(${height}, 2ch)`,
          }}
        >
          {Array.from({ length: width * height }).map((_, i) => (
            <div key={i} className="border-[0.5px] border-zinc-200/50" />
          ))}
        </div>
      )}

      {cells.map((cell) => {
        const selected =
          isSelected(cell.row, cell.col) ||
          (cell.span === 2 && isSelected(cell.row, cell.col + 1));
        return (
          <span
            key={cell.key}
            className={cn(
              'flex items-center justify-center whitespace-pre overflow-hidden relative z-10',
              cell.span === 2 && 'col-span-2',
              selected && 'bg-[#002451] text-white'
            )}
            onMouseDown={() => handleMouseDown(cell.row, cell.col)}
            onMouseEnter={() => {
              handleMouseEnter(cell.row, cell.col);
              onCellHover?.({
                char: cell.char,
                r: cell.row,
                c: cell.col,
                span: cell.span,
              });
            }}
          >
            {cell.char}
          </span>
        );
      })}
    </div>
  );
});
