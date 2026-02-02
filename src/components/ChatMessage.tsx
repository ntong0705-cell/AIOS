'use client';

import { cn } from '@/lib/utils';
import type { ModelMessage } from 'ai';
import { User, Bot, Cpu } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

interface ChatMessageProps {
  message: ModelMessage;
  className?: string;
}

export function ChatMessage({ message, className }: ChatMessageProps) {
  const { role, content } = message;

  return (
    <div className={cn('flex flex-col gap-1.5 p-3', className)}>
      <div className="flex items-center gap-2">
        <Avatar className="h-5 w-5 rounded-none border border-zinc-200 bg-zinc-50">
          <AvatarFallback className="rounded-none bg-transparent">
            {role === 'user' ? (
              <User className="h-3 w-3 text-blue-600" />
            ) : role === 'assistant' ? (
              <Bot className="h-3 w-3 text-zinc-900" />
            ) : (
              <Cpu className="h-3 w-3 text-red-600" />
            )}
          </AvatarFallback>
        </Avatar>
        <span
          className={cn(
            'text-[9px] font-bold uppercase tracking-tighter',
            role === 'user' && 'text-blue-600',
            role === 'assistant' && 'text-zinc-900',
            role === 'system' && 'text-red-600'
          )}
        >
          {role}
        </span>
        <span className="text-[8px] opacity-20">---</span>
      </div>
      <div
        className={cn(
          'leading-relaxed break-words whitespace-pre-wrap text-zinc-700 font-mono text-[10px]',
          role === 'system' && 'text-zinc-400 italic'
        )}
      >
        {typeof content === 'string'
          ? content
          : JSON.stringify(content, null, 2)}
      </div>
    </div>
  );
}
