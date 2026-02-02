'use client';

import React from 'react';
import { Search, Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEVTOOLS_STRINGS } from '../constants';

interface ToolbarProps {
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  showSnapshots: boolean;
  setShowSnapshots: (show: boolean) => void;
  isEditMode: boolean;
  onToggleEdit: () => void;
}

export function Toolbar({
  searchTerm,
  setSearchTerm,
  showSnapshots,
  setShowSnapshots,
  isEditMode,
  onToggleEdit,
}: ToolbarProps) {
  return (
    <div className="px-4 py-2 border-b border-zinc-100 flex items-center justify-between shrink-0 gap-3">
      <div className="flex-1 relative">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-zinc-300" />
        <input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={DEVTOOLS_STRINGS.CONTEXT.SEARCH_PLACEHOLDER}
          className="w-full bg-zinc-50 border-none pl-7 pr-2 py-1 text-[10px] focus:ring-0 focus:bg-zinc-100 rounded-sm"
        />
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={() => setShowSnapshots(!showSnapshots)}
          className={cn(
            'p-1.5',
            showSnapshots
              ? 'text-zinc-900 bg-zinc-50'
              : 'text-zinc-300 hover:text-zinc-900'
          )}
        >
          <Save className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-3 bg-zinc-100 mx-1" />
        <button
          onClick={onToggleEdit}
          className={cn(
            'text-[9px] font-bold px-2 py-1 border transition-all',
            isEditMode
              ? 'bg-zinc-900 text-white border-zinc-900'
              : 'text-zinc-400 border-zinc-200 hover:border-zinc-400'
          )}
        >
          {isEditMode ? DEVTOOLS_STRINGS.CONTEXT.DONE : DEVTOOLS_STRINGS.CONTEXT.SOURCE_MODE}
        </button>
      </div>
    </div>
  );
}
