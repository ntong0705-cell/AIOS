'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

interface ChatSectionInputProps {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  isLoading: boolean;
  error: string | null;
}

export function ChatSectionInput({
  value,
  onChange,
  onSend,
  isLoading,
  error,
}: ChatSectionInputProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className="px-6 py-4 bg-white">
      {error && (
        <div className="mb-2 text-[10px] text-zinc-400 font-mono">
          ERROR: {error}
        </div>
      )}
      <div className="relative flex items-center">
        <span className="absolute left-0 text-zinc-300 font-mono text-sm">$</span>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isLoading}
          autoFocus
          placeholder={isLoading ? "..." : ""}
          className={cn(
            "flex-1 bg-transparent text-sm font-mono pl-5 focus:outline-none text-zinc-800 placeholder:text-zinc-200 disabled:opacity-50",
            isLoading && "opacity-70"
          )}
        />
        {isLoading && (
          <Loader2 className="size-3 text-zinc-300 animate-spin" />
        )}
      </div>
    </div>
  );
}
