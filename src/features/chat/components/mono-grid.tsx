'use client';

import React, { useRef, useEffect } from 'react';
import Ansi from 'ansi-to-react';
import { cn } from '@/lib/utils';

interface MonoGridProps {
  output: string;
  isStreaming?: boolean;
  className?: string;
  onClick?: (x: number, y: number) => void;
}

/**
 * MonoGrid Component
 * A light-themed, PowerShell-inspired minimalist grid for displaying terminal output.
 */
export function MonoGrid({ output, isStreaming, className, onClick }: MonoGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [output]);

  const handleGridClick = (e: React.MouseEvent) => {
    if (!onClick || !preRef.current || !measureRef.current) return;

    // Get click position relative to the <pre> element which contains the text
    const rect = preRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Dynamically measure character dimensions
    // Width is total width divided by columns (80)
    // Height is measured from a single line of text in the same font/style
    const charWidth = rect.width / 80;
    const charHeight = measureRef.current.getBoundingClientRect().height;

    const col = Math.min(79, Math.max(0, Math.floor(x / charWidth)));
    const row = Math.min(39, Math.max(0, Math.floor(y / charHeight)));

    onClick(col, row);
  };

  return (
    <div 
      ref={containerRef}
      onClick={handleGridClick}
      className={cn(
        "relative flex-1 w-full h-full overflow-auto bg-[#fdfdfd] text-zinc-700 font-mono text-[13px] leading-[1.6] p-8 cursor-crosshair transition-colors duration-500",
        // Subtle grid background
        "bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:20px_20px]",
        className
      )}
    >
      {/* Paper-like texture overlay */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[url('https://www.transparenttextures.com/patterns/p6.png')]" />
      
      {/* Hidden measurement span to get real character height including line-height */}
      <span ref={measureRef} className="absolute opacity-0 pointer-events-none whitespace-pre select-none">X</span>
      
      <div className="relative z-10 max-w-full">
        <pre ref={preRef} className="whitespace-pre-wrap break-words selection:bg-zinc-200 selection:text-zinc-900">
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
