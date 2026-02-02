'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { DEVTOOLS_STRINGS } from '../constants';

interface EnvTabProps {
  showGrid: boolean;
  onToggleGrid: () => void;
  gridWidth: number;
  gridHeight: number;
}

export function EnvTab({ showGrid, onToggleGrid, gridWidth, gridHeight }: EnvTabProps) {
  return (
    <div className="p-6 space-y-8 text-[11px] font-bold">
      <div className="space-y-4">
        <div className="flex items-center justify-between text-zinc-900 border-b border-zinc-50 pb-2">
          <span>{DEVTOOLS_STRINGS.ENV.VISUAL_AID}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-zinc-400">
            {DEVTOOLS_STRINGS.ENV.GRID_OVERLAY}
          </span>
          <button
            onClick={onToggleGrid}
            className={cn(
              'px-3 py-1 border transition-all text-[10px]',
              showGrid
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-300 border-zinc-200'
            )}
          >
            {showGrid
              ? DEVTOOLS_STRINGS.ENV.GRID_ON
              : DEVTOOLS_STRINGS.ENV.GRID_OFF}
          </button>
        </div>
      </div>
      <div className="space-y-4">
        <div className="text-zinc-900 border-b border-zinc-50 pb-2">
          {DEVTOOLS_STRINGS.ENV.KERNEL_SPECS}
        </div>
        <div className="grid grid-cols-2 gap-px bg-zinc-100 border border-zinc-100 shadow-sm">
          <div className="bg-white p-3">
            <div className="text-zinc-300 text-[9px] mb-1">
              {DEVTOOLS_STRINGS.ENV.RESOLUTION}
            </div>
            <div className="text-zinc-900">
              {gridWidth}x{gridHeight}
            </div>
          </div>
          <div className="bg-white p-3">
            <div className="text-zinc-300 text-[9px] mb-1">
              {DEVTOOLS_STRINGS.ENV.ASPECT_RATIO}
            </div>
            <div className="text-zinc-900">
              {DEVTOOLS_STRINGS.ENV.RATIO_VALUE}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
