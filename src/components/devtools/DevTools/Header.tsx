'use client';

import React from 'react';
import { MousePointer2, ChevronRight } from 'lucide-react';
import { DEVTOOLS_STRINGS } from '../constants';

interface HeaderProps {
  activeTab: string;
  hoveredCell: { char: string; r: number; c: number; span: number } | null;
  onClose: () => void;
}

export function Header({ activeTab, hoveredCell, onClose }: HeaderProps) {
  return (
    <header className="h-9 flex items-center justify-between px-4 border-b border-zinc-100 shrink-0">
      <div className="flex items-center gap-4 text-[10px] font-bold text-zinc-400">
        <span className="text-zinc-900">
          {DEVTOOLS_STRINGS.TAB_TITLES[activeTab as keyof typeof DEVTOOLS_STRINGS.TAB_TITLES]}
        </span>
        {hoveredCell && (
          <div className="flex items-center gap-1.5 border-l border-zinc-100 pl-4">
            <MousePointer2 className="w-3 h-3" />
            <span className="text-zinc-900">
              {hoveredCell.r}行:{hoveredCell.c}列
            </span>
            <span className="opacity-20">|</span>
            <span className="font-mono text-zinc-500">
              &quot;{hoveredCell.char}&quot;
            </span>
          </div>
        )}
      </div>
      <button
        onClick={onClose}
        className="text-zinc-300 hover:text-zinc-900"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </header>
  );
}
