import React from 'react';
import { MonoGrid } from './mono-grid';

interface TerminalSectionProps {
  output: string;
  isLoading: boolean;
  onTerminalClick?: (x: number, y: number) => void;
}

export function TerminalSection({ output, isLoading, onTerminalClick }: TerminalSectionProps) {
  return (
    <div className="w-full h-full border-r border-zinc-200 flex flex-col bg-white">
      <div className="h-[46px] px-6 border-b border-zinc-100 bg-zinc-50/50 flex items-center justify-between shrink-0">
        <h2 className="text-[10px] font-mono text-zinc-300 uppercase tracking-[0.3em] flex items-center gap-2">
          <span className="size-1.5 rounded-sm bg-zinc-200 shadow-sm" />
          Physical_Buffer_80x40
        </h2>
        <div className="flex gap-1.5 opacity-30">
          <div className="size-1 rounded-full bg-zinc-400" />
          <div className="size-1 rounded-full bg-zinc-400" />
          <div className="size-1 rounded-full bg-zinc-400" />
        </div>
      </div>
      <div className="flex-1 overflow-hidden relative bg-[#fdfdfd]">
        <MonoGrid 
          output={output || "SYSTEM_BOOT_SUCCESS\nREADY_FOR_SEQUENCE..."} 
          isStreaming={isLoading}
          onClick={onTerminalClick}
        />
        
        {/* Subtle inner shadow for depth */}
        <div className="absolute inset-0 pointer-events-none shadow-[inset_0_2px_10px_rgba(0,0,0,0.01)]" />
      </div>
    </div>
  );
}
