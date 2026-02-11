'use client';

import React, { useRef, useEffect } from 'react';
import Ansi from 'ansi-to-react';
import { cn } from '@/lib/utils';

interface MonoGridProps {
  output: string;
  isStreaming?: boolean;
  className?: string;
}

/**
 * MonoGrid Component
 * A light-themed, PowerShell-inspired minimalist grid for displaying terminal output.
 * Focused on clean aesthetics, subtle colors, and a physical grid-like feel.
 */
export function MonoGrid({ output, isStreaming, className }: MonoGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [output]);

  return (
    <div 
      ref={containerRef}
      className={cn(
        "relative flex-1 w-full h-full overflow-auto bg-[#fdfdfd] text-zinc-700 font-mono text-[13px] leading-[1.6] p-8 transition-colors duration-500",
        // Subtle grid background
        "bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:20px_20px]",
        className
      )}
    >
      {/* Paper-like texture overlay */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[url('https://www.transparenttextures.com/patterns/p6.png')]" />
      
      <div className="relative z-10 max-w-full">
        <pre className="whitespace-pre-wrap break-words selection:bg-zinc-200 selection:text-zinc-900">
          <Ansi linkify={false} useClasses={true}>
            {output}
          </Ansi>
          {isStreaming && (
            <span className="inline-block w-[8px] h-[15px] bg-zinc-400/50 ml-1 animate-pulse align-middle" />
          )}
        </pre>
      </div>

      <style jsx global>{`
        /* Minimalist ANSI Overrides for Light Theme */
        .ansi-black-fg { color: #18181b; }
        .ansi-red-fg { color: #e11d48; font-weight: 500; }
        .ansi-green-fg { color: #10b981; }
        .ansi-yellow-fg { color: #d97706; }
        .ansi-blue-fg { color: #2563eb; }
        .ansi-magenta-fg { color: #d946ef; }
        .ansi-cyan-fg { color: #0891b2; }
        .ansi-white-fg { color: #71717a; }
        
        .ansi-black-bg { background-color: #18181b; color: #f4f4f5; padding: 0 2px; border-radius: 2px; }
        .ansi-red-bg { background-color: #fecdd3; }
        .ansi-green-bg { background-color: #d1fae5; }
        
        /* Specific highlight style from the user image */
        pre b, pre strong {
          font-weight: 600;
        }
      `}</style>
    </div>
  );
}
