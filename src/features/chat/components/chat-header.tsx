'use client';

import React from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface ChatSectionHeaderProps {
  viewMode?: 'normal' | 'raw' | 'json' | 'agent';
  onViewModeChange?: (mode: 'normal' | 'raw' | 'json' | 'agent') => void;
}

export function ChatSectionHeader({
  viewMode = 'normal',
  onViewModeChange,
}: ChatSectionHeaderProps) {
  const isViewMode = (value: string): value is 'normal' | 'raw' | 'json' | 'agent' => (
    value === 'normal' || value === 'raw' || value === 'json' || value === 'agent'
  );

  return (
    <div className="h-10 px-6 flex items-center justify-between bg-white border-b border-zinc-100 sticky top-0 z-10">
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest">
          AIOS
        </span>
      </div>
      
      <div className="flex items-center gap-4">
        <Tabs 
          value={viewMode} 
          onValueChange={(val) => {
            if (isViewMode(val)) {
              onViewModeChange?.(val);
            }
          }}
          className="h-7"
        >
          <TabsList variant="line" className="h-7 bg-transparent p-0 gap-0">
            <TabsTrigger value="normal" className="text-[9px] px-3 uppercase font-mono tracking-tighter h-full">NORMAL</TabsTrigger>
            <TabsTrigger value="raw" className="text-[9px] px-3 uppercase font-mono tracking-tighter h-full">RAW</TabsTrigger>
            <TabsTrigger value="json" className="text-[9px] px-3 uppercase font-mono tracking-tighter h-full">JSON</TabsTrigger>
            <TabsTrigger value="agent" className="text-[9px] px-3 uppercase font-mono tracking-tighter h-full">AGENT</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
    </div>
  );
}
