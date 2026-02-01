"use client";

import React, { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { isWideChar } from "@/lib/char-utils";

interface TerminalScreenProps {
  content: string;
  width?: number; // Visual Columns (not string length)
  height?: number; // Rows
  className?: string;
}

interface Coordinate {
  r: number;
  c: number;
}

export function TerminalScreen({
  content,
  width = 80,
  height = 25,
  className,
}: TerminalScreenProps) {
  const [selectionStart, setSelectionStart] = useState<Coordinate | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<Coordinate | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);

  const cells = React.useMemo(() => {
    const lines = content.split("\n");
    const gridCells: Array<{ char: string; row: number; col: number; span: number; key: string }> = [];

    for (let r = 0; r < height; r++) {
      let c = 0;
      const line = lines[r] || "";
      const chars = line.split("");
      
      for (let i = 0; i < chars.length; i++) {
        if (c >= width) break;

        const char = chars[i];
        const span = isWideChar(char) ? 2 : 1;

        // If a wide char effectively overflows the last column, skip it or handle wrap (here we skip/truncate)
        if (c + span > width) break;

        gridCells.push({
          char,
          row: r,
          col: c, // Visual column start
          span,
          key: `${r}-${c}`,
        });

        c += span;
      }

      // Fill remaining space with empty spaces
      while (c < width) {
        gridCells.push({
          char: " ",
          row: r,
          col: c,
          span: 1,
          key: `${r}-${c}`,
        });
        c += 1;
      }
    }
    return gridCells;
  }, [content, width, height]);

  const handleMouseDown = (r: number, c: number) => {
    setSelectionStart({ r, c });
    setSelectionEnd({ r, c });
    setIsSelecting(true);
  };

  const handleMouseEnter = (r: number, c: number) => {
    if (isSelecting) {
      setSelectionEnd({ r, c });
    }
  };

  const handleMouseUp = () => {
    setIsSelecting(false);
  };

  // Determine if a cell is within the selection rectangle
  const isSelected = useCallback((r: number, c: number) => {
    if (!selectionStart || !selectionEnd) return false;
    
    const minR = Math.min(selectionStart.r, selectionEnd.r);
    const maxR = Math.max(selectionStart.r, selectionEnd.r);
    const minC = Math.min(selectionStart.c, selectionEnd.c);
    const maxC = Math.max(selectionStart.c, selectionEnd.c);

    return r >= minR && r <= maxR && c >= minC && c <= maxC;
  }, [selectionStart, selectionEnd]);

  // Handle Copy
  useEffect(() => {
    const handleCopy = (e: ClipboardEvent) => {
      if (!selectionStart || !selectionEnd) return;

      const minR = Math.min(selectionStart.r, selectionEnd.r);
      const maxR = Math.max(selectionStart.r, selectionEnd.r);
      const minC = Math.min(selectionStart.c, selectionEnd.c);
      const maxC = Math.max(selectionStart.c, selectionEnd.c);

      let text = "";
      for (let r = minR; r <= maxR; r++) {
        let rowText = "";
        // Reconstruct row text from cells strictly within the column bounds
        // This is tricky because of sparse 'cells' array. 
        // We can iterate visual columns and find the matching cell.
        for (let c = minC; c <= maxC; c++) {
           const cell = cells.find(cell => cell.row === r && cell.col === c);
           if (cell) {
             rowText += cell.char;
             // If it's a wide char, skip the next column index
             if (cell.span === 2) {
               // We only append the char once, but the loop continues.
               // However, we need to handle the loop correctly for wide chars crossing boundary?
               // Actually, `cells` contains distinct items. A wide char at col X spans X and X+1.
               // If our selection starts at X+1, we might miss the char or get half.
               // For simplicity, if a cell overlaps the selection, include it.
             }
           } else {
             // If no cell starts here, it might be the second half of a wide char
             const prevCell = cells.find(cell => cell.row === r && cell.col === c - 1 && cell.span === 2);
             if (!prevCell) {
                 // Or just empty space not in cells list? 
                 // Our cells list fills spaces, so this shouldn't happen unless bug.
             }
           }
        }
        // Optimize: simpler 2D lookup or just filter the cells list
        const rowCells = cells.filter(cell => 
            cell.row === r && 
            cell.col >= minC && 
            (cell.col + cell.span - 1) <= maxC
        ).sort((a, b) => a.col - b.col);
        
        // Simple join for now. 
        // Note: Rectangular copy in terminals usually fills gaps with spaces.
        // We need to preserve visual spacing.
        
        let visualCol = minC;
        rowCells.forEach(cell => {
           // Add padding if there's a gap between expected visualCol and cell.col
           if (cell.col > visualCol) {
             rowText += " ".repeat(cell.col - visualCol);
           }
           rowText += cell.char;
           visualCol = cell.col + cell.span;
        });
        
        text += rowText + "\n";
      }

      e.clipboardData?.setData("text/plain", text);
      e.preventDefault();
    };

    document.addEventListener("copy", handleCopy);
    return () => document.removeEventListener("copy", handleCopy);
  }, [selectionStart, selectionEnd, cells]);

  return (
    <div
      className={cn(
        "bg-white text-[#002451] inline-grid select-none cursor-default border-2 border-[#002451]",
        className
      )}
      style={{
        gridTemplateColumns: `repeat(${width}, 1ch)`,
        gridTemplateRows: `repeat(${height}, 2ch)`,
        fontFamily: '"Maple Mono NF CN", ui-monospace, monospace',
        fontSize: "16px",
        lineHeight: "2ch",
      }}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {cells.map((cell) => {
        const selected = isSelected(cell.row, cell.col) || (cell.span === 2 && isSelected(cell.row, cell.col + 1));
        return (
          <span
            key={cell.key}
            className={cn(
              "flex items-center justify-center whitespace-pre overflow-hidden",
              cell.span === 2 && "col-span-2",
              selected && "bg-[#002451] text-white"
            )}
            onMouseDown={() => handleMouseDown(cell.row, cell.col)}
            onMouseEnter={() => handleMouseEnter(cell.row, cell.col)}
          >
            {cell.char}
          </span>
        );
      })}
    </div>
  );
}

