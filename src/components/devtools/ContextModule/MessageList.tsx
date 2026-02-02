'use client';

import React, { useState } from 'react';
import { ChatMessage } from '@/components/ChatMessage';
import TextareaAutosize from 'react-textarea-autosize';
import { Pencil, Copy, Trash2, Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UIMessage } from 'ai';

interface MessageListProps {
  messages: UIMessage[];
  setMessages: (messages: UIMessage[] | ((prev: UIMessage[]) => UIMessage[])) => void;
  onSaveEditing: (id: string, value: string) => Promise<void>;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}

export function MessageList({
  messages,
  setMessages,
  onSaveEditing,
  scrollRef,
}: MessageListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const startEditing = (id: string, initialValue: string) => {
    setEditingId(id);
    setEditValue(initialValue);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditValue('');
  };

  const handleSave = async (id: string) => {
    await onSaveEditing(id, editValue);
    setEditingId(null);
    setEditValue('');
  };

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-auto divide-y divide-zinc-50"
    >
      {messages.map((msg) => (
        <div key={msg.id} className="group relative">
          <div
            className={cn(
              'absolute left-0 top-0 bottom-0 w-[2px]',
              msg.role === 'user'
                ? 'bg-blue-400'
                : msg.role === 'assistant'
                  ? 'bg-zinc-900'
                  : 'bg-red-200'
            )}
          />
          {editingId === msg.id ? (
            <div className="p-4 space-y-2">
              <TextareaAutosize
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                className="w-full bg-zinc-50 border border-zinc-200 p-2 text-[10px] font-mono focus:outline-none focus:border-zinc-900"
              />
              <div className="flex justify-end gap-1">
                <button onClick={cancelEditing} className="p-1 text-zinc-400 hover:text-zinc-900">
                  <X className="w-3 h-3" />
                </button>
                <button onClick={() => handleSave(msg.id)} className="p-1 text-emerald-500 hover:text-emerald-700">
                  <Check className="w-3 h-3" />
                </button>
              </div>
            </div>
          ) : (
            <ChatMessage
              message={msg}
              className={cn(msg.role === 'system' && 'bg-zinc-50/50')}
            />
          )}
          
          {!editingId && (
            <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 flex items-center gap-1 bg-white/80 backdrop-blur p-1 border border-zinc-100 shadow-sm">
              <button
                onClick={() => {
                  const text = msg.parts.find(p => p.type === 'text')?.text || '';
                  startEditing(msg.id, text);
                }}
                className="p-1 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-900"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                onClick={() =>
                  navigator.clipboard.writeText(JSON.stringify(msg.parts))
                }
                className="p-1 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-900"
              >
                <Copy className="w-3 h-3" />
              </button>
              <button
                onClick={() =>
                  setMessages((prev) => prev.filter((m) => m.id !== msg.id))
                }
                className="p-1 hover:bg-red-50 text-zinc-400 hover:text-red-600"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      ))}
      <div className="h-20" />
    </div>
  );
}
