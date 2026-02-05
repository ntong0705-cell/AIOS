'use client';

import React, { useCallback, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { createGridCells, type GridCell } from '../utils/grid';
import { TerminalIcon, CopyIcon, Trash2Icon } from 'lucide-react';

// PowerShell-style terminal colors
export const POWERSHELL_COLORS = {
  bg: '#012456',        // PowerShell blue background
  fg: '#eeedf2',        // PowerShell white text
  headerBg: '#1a1a1a',  // Dark header
  headerFg: '#cccccc',  // Light gray text
  accent: '#0078d4',    // Windows blue accent
  error: '#ff6b6b',     // Error red
  success: '#4caf50',   // Success green
  warning: '#ffc107',   // Warning yellow
};

interface PowerShellTerminalProps {
  content: string;
  width?: number;
  height?: number;
  isLoading?: boolean;
  onClear?: () => void;
  onCopy?: () => void;
}

/**
 * PowerShell-style Terminal Component
 */
export function PowerShellTerminal({
  content,
  width = 30,
  height = 20,
  isLoading,
  onClear,
  onCopy,
}: PowerShellTerminalProps) {
  const cells = useMemo(
    () => createGridCells(content, width, height),
    [content, width, height]
  );

  const handleCopy = useCallback(() => {
    if (onCopy) {
      onCopy();
    } else {
      navigator.clipboard.writeText(content);
    }
  }, [content, onCopy]);

  return (
    <div
      className="flex flex-col overflow-hidden rounded-sm shadow-2xl"
      style={{
        backgroundColor: POWERSHELL_COLORS.bg,
        border: `1px solid ${POWERSHELL_COLORS.headerBg}`,
      }}
    >
      {/* PowerShell Title Bar */}
      <div
        className="flex items-center justify-between px-3 py-2"
        style={{
          backgroundColor: POWERSHELL_COLORS.headerBg,
          borderBottom: `1px solid #333`,
        }}
      >
        <div className="flex items-center gap-2">
          <TerminalIcon className="size-4" style={{ color: POWERSHELL_COLORS.fg }} />
          <span
            className="text-xs font-semibold"
            style={{ color: POWERSHELL_COLORS.fg }}
          >
            AIOS PowerShell
          </span>
        </div>
        <div className="flex items-center gap-1">
          {isLoading && (
            <span className="mr-2 text-xs" style={{ color: POWERSHELL_COLORS.warning }}>
              ●
            </span>
          )}
          <button
            onClick={handleCopy}
            className="flex h-6 w-6 items-center justify-center rounded-none hover:bg-white/10"
            title="Copy"
          >
            <CopyIcon className="size-3" style={{ color: POWERSHELL_COLORS.fg }} />
          </button>
          {onClear && (
            <button
              onClick={onClear}
              className="flex h-6 w-6 items-center justify-center rounded-none hover:bg-white/10"
              title="Clear"
            >
              <Trash2Icon className="size-3" style={{ color: POWERSHELL_COLORS.fg }} />
            </button>
          )}
        </div>
      </div>

      {/* PowerShell Content Area */}
      <div
        className="relative overflow-auto p-4"
        style={{
          backgroundColor: POWERSHELL_COLORS.bg,
          minHeight: '400px',
        }}
      >
        {/* Grid Display */}
        <div
          className="inline-grid font-mono"
          style={{
            gridTemplateColumns: `repeat(${width}, 1ch)`,
            gridTemplateRows: `repeat(${height}, 1.4em)`,
            fontSize: '16px',
            lineHeight: '1.4em',
            color: POWERSHELL_COLORS.fg,
          }}
        >
          {cells.map((cell) => (
            <span
              key={cell.key}
              className={cn(
                'flex items-center justify-center overflow-hidden whitespace-pre',
                cell.span === 2 && 'col-span-2'
              )}
            >
              {cell.char}
            </span>
          ))}
        </div>

        {/* Cursor */}
        {isLoading && (
          <span
            className="absolute bottom-4 left-4 h-5 w-2 animate-pulse"
            style={{ backgroundColor: POWERSHELL_COLORS.fg }}
          />
        )}
      </div>

      {/* PowerShell Status Bar */}
      <div
        className="flex items-center justify-between border-t px-3 py-1.5 text-xs"
        style={{
          backgroundColor: POWERSHELL_COLORS.headerBg,
          borderTopColor: '#333',
          color: '#888',
        }}
      >
        <span>30x20 Grid</span>
        <span>PS AIOS:\&gt;</span>
      </div>
    </div>
  );
}
