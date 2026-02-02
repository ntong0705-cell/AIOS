'use client';

import React, { useState } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import { Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEVTOOLS_STRINGS } from '../constants';

interface InputAreaProps {
  onSendMessage: (text: string, role?: string) => void;
  isLoading: boolean;
}

export function InputArea({ onSendMessage, isLoading }: InputAreaProps) {
  const [inputValue, setInputValue] = useState('');

  const handleSend = () => {
    if (!inputValue.trim() || isLoading) return;
    onSendMessage(inputValue.trim(), 'user');
    setInputValue('');
  };

  return (
    <div className="p-4 border-t border-zinc-100 bg-white shrink-0">
      <div className="relative">
        <TextareaAutosize
          className="w-full min-h-[40px] bg-zinc-50 border border-zinc-100 p-3 text-[11px] font-mono outline-none focus:border-zinc-300 transition-all resize-none pr-12"
          placeholder={DEVTOOLS_STRINGS.CONTEXT.INPUT_PLACEHOLDER}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          disabled={isLoading}
        />
        <button
          onClick={handleSend}
          disabled={isLoading || !inputValue.trim()}
          className={cn(
            'absolute bottom-2 right-2 p-1.5 bg-zinc-900 text-white transition-opacity',
            (isLoading || !inputValue.trim()) && 'opacity-20'
          )}
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
