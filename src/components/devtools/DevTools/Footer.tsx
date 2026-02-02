'use client';

import React from 'react';
import { Cpu } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEVTOOLS_STRINGS } from '../constants';

interface FooterProps {
  isLoading: boolean;
  latency?: number;
  contentLength: number;
}

export function Footer({ isLoading, latency, contentLength }: FooterProps) {
  return (
    <footer className="h-7 border-t border-zinc-100 px-4 flex items-center justify-between text-[9px] font-bold text-zinc-400">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'w-2 h-2 rounded-full transition-colors',
            isLoading ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'
          )}
        />
        <span className="text-zinc-900">
          {isLoading
            ? DEVTOOLS_STRINGS.FOOTER.STATUS_RUNNING
            : DEVTOOLS_STRINGS.FOOTER.STATUS_READY}
        </span>
        {latency && (
          <span className="opacity-30">
            | {DEVTOOLS_STRINGS.FOOTER.LATENCY_PREFIX}
            {latency}ms
          </span>
        )}
      </div>
      <div className="flex items-center gap-4">
        <span>
          {DEVTOOLS_STRINGS.FOOTER.SPACE_USAGE}
          {contentLength} {DEVTOOLS_STRINGS.FOOTER.BYTES}
        </span>
        <Cpu className="w-3 h-3 text-zinc-200" />
      </div>
    </footer>
  );
}
