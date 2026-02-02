'use client';

import React, { useState, useCallback } from 'react';
import { Activity, Settings, Monitor } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ChatMessage } from '@/components/ChatMessage';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from '@/components/ui/input-group';
import TextareaAutosize from 'react-textarea-autosize';
import type { ModelMessage } from 'ai';

interface DevToolsProps {
  content: string;
  messages: ModelMessage[];
  width: number;
  height: number;
  onRefresh: () => void;
  onSendMessage: (text: string) => void;
  isLoading: boolean;
  latency?: number;
}

export const DevTools = React.memo(function DevTools({
  content,
  messages,
  width,
  height,
  onRefresh,
  onSendMessage,
  isLoading,
  latency,
}: DevToolsProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [inputValue, setInputValue] = useState('');

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!inputValue.trim() || isLoading) return;
      onSendMessage(inputValue);
      setInputValue('');
    },
    [inputValue, isLoading, onSendMessage]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit]
  );

  if (!isOpen) {
    return (
      <div className="fixed bottom-0 right-0 z-50">
        <button
          onClick={() => setIsOpen(true)}
          className="px-3 py-1 bg-zinc-900 text-white text-[10px] uppercase tracking-widest border-t border-l border-zinc-800 hover:bg-zinc-800 transition-colors"
        >
          [ DevTools ]
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-0 right-0 z-50 flex flex-col w-[400px] h-[500px] bg-white border-l border-t border-zinc-300 shadow-none font-mono text-[10px] rounded-none">
      {/* Minimal Header */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-100 border-b border-zinc-200 shrink-0">
        <div className="flex items-center gap-2 text-zinc-800 font-bold">
          <Activity className="w-3 h-3" />
          <span className="tracking-tight uppercase text-[10px]">
            Debug_Panel
          </span>
          <span className="text-zinc-400 font-normal opacity-50">v1.0.0</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-zinc-500 font-bold tracking-tighter">
            {latency ? `${latency}MS` : '---'}
          </span>
          <button
            onClick={() => setIsOpen(false)}
            className="hover:text-zinc-400 transition-colors font-bold"
          >
            [X]
          </button>
        </div>
      </div>

      <Tabs
        defaultValue="messages"
        className="flex-1 flex flex-col min-h-0 gap-0"
      >
        <div className="px-2 bg-zinc-50 border-b border-zinc-200">
          <TabsList variant="line" className="h-8 justify-start">
            <TabsTrigger
              value="messages"
              className="text-[9px] font-bold uppercase"
            >
              Messages
            </TabsTrigger>
            <TabsTrigger value="env" className="text-[9px] font-bold uppercase">
              Env
            </TabsTrigger>
            <TabsTrigger
              value="payload"
              className="text-[9px] font-bold uppercase"
            >
              Payload
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Messages Tab */}
        <TabsContent
          value="messages"
          className="flex-1 min-h-0 m-0 p-0 border-none outline-none data-[state=inactive]:hidden flex flex-col overflow-hidden"
        >
          <ScrollArea className="flex-1 min-h-0">
            <div className="divide-y divide-zinc-100">
              {messages.map((msg, i) => (
                <ChatMessage key={i} message={msg} />
              ))}
            </div>
          </ScrollArea>

          {/* Chat Input */}
          <div className="p-2 bg-zinc-50 border-t border-zinc-200 shrink-0">
            <InputGroup className="bg-white border-zinc-300">
              <TextareaAutosize
                data-slot="input-group-control"
                className="flex min-h-[40px] w-full resize-none bg-transparent px-3 py-2 text-[10px] outline-none transition-none font-mono"
                placeholder="PROMPT AIOS KERNEL..."
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
              />
              <InputGroupAddon align="inline-end" className="pr-1">
                <InputGroupButton
                  onClick={() => handleSubmit()}
                  disabled={isLoading || !inputValue.trim()}
                  variant="default"
                  className="bg-zinc-900 text-white hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400"
                >
                  {isLoading ? '...' : 'RUN'}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </div>
        </TabsContent>

        {/* Env Tab */}
        <TabsContent
          value="env"
          className="flex-1 min-h-0 m-0 p-0 border-none outline-none data-[state=inactive]:hidden overflow-hidden"
        >
          <ScrollArea className="h-full min-h-0">
            <div className="p-4 space-y-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-bold text-zinc-400 uppercase tracking-widest text-[9px]">
                  <Settings className="w-3 h-3" />
                  Actions
                </div>
                <button
                  onClick={onRefresh}
                  disabled={isLoading}
                  className="h-8 px-4 border border-zinc-900 text-zinc-900 hover:bg-zinc-900 hover:text-white disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-zinc-900 transition-none font-bold uppercase tracking-widest text-[9px] w-full text-center"
                >
                  {isLoading ? 'Executing...' : 'Regenerate_UI'}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 font-bold text-zinc-400 uppercase tracking-widest text-[9px]">
                  <Monitor className="w-3 h-3" />
                  State
                </div>
                <div className="grid grid-cols-2 gap-px bg-zinc-200 border border-zinc-200">
                  <div className="bg-white p-2">
                    <div className="text-zinc-400 uppercase text-[8px] mb-1">
                      Grid
                    </div>
                    <div className="font-bold">
                      {width}x{height}
                    </div>
                  </div>
                  <div className="bg-white p-2">
                    <div className="text-zinc-400 uppercase text-[8px] mb-1">
                      Buffer
                    </div>
                    <div className="font-bold">{content.length}b</div>
                  </div>
                </div>
              </div>
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Payload Tab */}
        <TabsContent
          value="payload"
          className="flex-1 min-h-0 m-0 p-0 border-none outline-none data-[state=inactive]:hidden overflow-hidden"
        >
          <ScrollArea className="h-full min-h-0 bg-zinc-50 font-mono">
            <div className="p-3 text-[9px] leading-tight text-zinc-500 whitespace-pre">
              {content}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>

      {/* Minimal Status Bar */}
      <div className="px-3 py-1 bg-zinc-900 text-zinc-500 border-t border-zinc-800 flex items-center justify-between shrink-0 text-[8px] uppercase tracking-tighter">
        <div className="flex items-center gap-2">
          <span
            className={cn(isLoading ? 'text-amber-500' : 'text-emerald-500')}
          >
            ● {isLoading ? 'BUSY' : 'READY'}
          </span>
          <span className="opacity-50">|</span>
          <span>Buffer_Flush_OK</span>
        </div>
        <div className="font-bold text-zinc-400">AIOS_KRNL_30X20</div>
      </div>
    </div>
  );
});
