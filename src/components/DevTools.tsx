"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw, Terminal, Eye, EyeOff, Activity } from "lucide-react";
import { cn } from "@/lib/utils";

interface DevToolsProps {
  content: string;
  width: number;
  height: number;
  onRefresh: () => void;
  isLoading: boolean;
  latency?: number;
}

export function DevTools({
  content,
  width,
  height,
  onRefresh,
  isLoading,
  latency,
}: DevToolsProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [showRaw, setShowRaw] = useState(false);

  if (!isOpen) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <Button
          onClick={() => setIsOpen(true)}
          variant="outline"
          size="icon"
          className="rounded-full shadow-lg bg-white border-zinc-200 hover:bg-zinc-50"
        >
          <Terminal className="w-4 h-4 text-zinc-600" />
        </Button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80 bg-white border border-zinc-200 shadow-xl rounded-lg overflow-hidden font-mono text-xs">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-zinc-50 border-b border-zinc-100">
        <div className="flex items-center gap-2 text-zinc-600 font-semibold">
          <Activity className="w-3.5 h-3.5" />
          <span>DevTools</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsOpen(false)}
            className="p-1 hover:bg-zinc-200 rounded text-zinc-400 hover:text-zinc-600 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="p-3 flex flex-col gap-3">
        {/* Actions */}
        <div className="flex items-center justify-between">
          <Button
            onClick={onRefresh}
            disabled={isLoading}
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1.5 w-full justify-center bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-700"
          >
            <RefreshCw className={cn("w-3 h-3", isLoading && "animate-spin")} />
            {isLoading ? "Generating..." : "Regenerate UI"}
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-2 text-zinc-500">
          <div className="flex flex-col gap-0.5 bg-zinc-50 p-2 rounded border border-zinc-100">
            <span className="uppercase tracking-wider text-[10px] opacity-70">Grid</span>
            <span className="font-semibold text-zinc-900">{width} × {height}</span>
          </div>
          <div className="flex flex-col gap-0.5 bg-zinc-50 p-2 rounded border border-zinc-100">
            <span className="uppercase tracking-wider text-[10px] opacity-70">Chars</span>
            <span className="font-semibold text-zinc-900">{content.length}</span>
          </div>
          <div className="flex flex-col gap-0.5 bg-zinc-50 p-2 rounded border border-zinc-100 col-span-2">
             <span className="uppercase tracking-wider text-[10px] opacity-70">Latency</span>
             <span className="font-semibold text-zinc-900">{latency ? `${latency}ms` : '-'}</span>
          </div>
        </div>

        {/* Raw View Toggle */}
        <div className="flex flex-col gap-2">
            <div 
                className="flex items-center gap-2 cursor-pointer hover:text-zinc-900 text-zinc-500 transition-colors select-none"
                onClick={() => setShowRaw(!showRaw)}
            >
                {showRaw ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>{showRaw ? "Hide Raw Output" : "Show Raw Output"}</span>
            </div>
            
            {showRaw && (
                <div className="bg-zinc-900 text-zinc-300 p-2 rounded text-[10px] overflow-auto max-h-32 whitespace-pre leading-none border border-zinc-800">
                    {content}
                </div>
            )}
        </div>
      </div>
    </div>
  );
}
