'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { ChatMessage } from '../hooks/use-aios-chat';
import { cn } from '@/lib/utils';
import { formatTMLForDisplay } from '../utils/format-tml';

import { Reasoning, ReasoningTrigger, ReasoningContent } from '@/components/ai-processing/reasoning';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

const Message = dynamic(() => import('@/components/chat/message').then(mod => mod.Message), { ssr: false });
const MessageContent = dynamic(() => import('@/components/chat/message').then(mod => mod.MessageContent), { ssr: false });
const MessageResponse = dynamic(() => import('@/components/chat/message').then(mod => mod.MessageResponse), { ssr: false });
const TMLRenderer = dynamic(() => import('@/components/terminal/tml-renderer').then(mod => mod.TMLRenderer), { ssr: false });

interface MessageItemProps {
  message: ChatMessage;
  isRawMode: boolean;
}

export function MessageItem({ message, isRawMode }: MessageItemProps) {
  const [showMeta, setShowMeta] = useState(false);
  
  const isTML = /<(Box|Stack|List|Text|Input|Ref)/i.test(message.content);
  const frameUI = message.frame?.ui;

  if (isRawMode) {
    const metadata = message.metadata as any;
    const atomicTML = metadata?.atomicTML;
    const hasSubAgent = Boolean(atomicTML);

    return (
      <div className={cn(
        "py-4 font-mono text-[11px] whitespace-pre-wrap border-b border-zinc-50",
        "text-zinc-500"
      )}>
        <div className={cn(
          "mb-1",
          "text-zinc-300"
        )}>[{message.role.toUpperCase()}]</div>
        {message.role === 'assistant' ? (
          <div className="space-y-2">
            <div>{message.frame?.thought || message.reasoning}</div>
            <div className="text-zinc-800">{message.frame?.chat || message.content}</div>
            
            {hasSubAgent ? (
              <Tabs defaultValue="god-agent" className="w-full mt-2">
                <TabsList variant="line" className="h-5 bg-transparent p-0 gap-3 border-none">
                  <TabsTrigger value="god-agent" className="text-[9px] px-0 uppercase font-mono tracking-tighter h-full opacity-50 data-[state=active]:opacity-100">INTENT (GOD)</TabsTrigger>
                  <TabsTrigger value="ui-architect" className="text-[9px] px-0 uppercase font-mono tracking-tighter h-full opacity-50 data-[state=active]:opacity-100">ATOMIC (UI-ARCH)</TabsTrigger>
                </TabsList>
                <TabsContent value="god-agent" className="mt-1 focus-visible:outline-none">
                  {message.frame?.ui && (
                    <div className="text-zinc-400 opacity-50">{formatTMLForDisplay(message.frame.ui)}</div>
                  )}
                </TabsContent>
                <TabsContent value="ui-architect" className="mt-1 focus-visible:outline-none">
                  <div className="text-zinc-400 opacity-50">{formatTMLForDisplay(atomicTML)}</div>
                </TabsContent>
              </Tabs>
            ) : (
              message.frame?.ui && (
                <div className="text-zinc-400 opacity-50">{formatTMLForDisplay(message.frame.ui)}</div>
              )
            )}
          </div>
        ) : (
          <div className="text-zinc-800">{message.content}</div>
        )}
      </div>
    );
  }

  return (
    <Message from={message.role === 'user' ? 'user' : 'assistant'} className="border-none py-2">
      <MessageContent className={cn(
        "max-w-2xl min-w-0",
        message.role === 'user' ? "ml-auto" : "w-full"
      )}>
        <div className="space-y-3">
          {/* Reasoning / Thinking Process */}
          {(message.frame?.thought || message.reasoning) && (
            <div className="mb-2">
              <Reasoning 
                isStreaming={message.id === 'streaming_id'} 
                defaultOpen={message.id === 'streaming_id'}
              >
                <ReasoningTrigger className="text-[10px] py-1 opacity-70 hover:opacity-100" />
                <ReasoningContent className="text-zinc-500 font-mono text-[11px] bg-zinc-50/50 p-3 rounded border border-zinc-100/50">
                  {message.frame?.thought || message.reasoning || ''}
                </ReasoningContent>
              </Reasoning>
            </div>
          )}

          {/* Chat text content */}
          {message.content && !isTML && (
            <div className={cn(
              "text-[13px] leading-relaxed",
              message.role === 'user' ? "text-zinc-900 font-medium" : "text-zinc-600"
            )}>
              <MessageResponse>{message.content}</MessageResponse>
            </div>
          )}

          {/* Rendered TML UI (Always visible if it's TML or has a frame) */}
          {(isTML || frameUI) && (
            <div className="w-full">
              <TMLRenderer content={frameUI || message.content} className="p-0" />
            </div>
          )}
          
          {/* RAW TML source toggle (moved to a separate simple button) */}
          {isTML && !frameUI && (
            <div className="pt-1">
              <button 
                onClick={() => setShowMeta(!showMeta)}
                className="text-[10px] font-mono text-zinc-300 hover:text-zinc-500 transition-colors"
              >
                {showMeta ? "[-] hide source" : "[+] show raw tml"}
              </button>
              
              {showMeta && (
                <div className="mt-2 space-y-2 border-l border-zinc-100 pl-4 py-1">
                  <div className="text-[9px] text-zinc-300 font-mono bg-zinc-50 p-2 rounded border border-zinc-100 overflow-x-auto whitespace-pre">
                    {message.content}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </MessageContent>
    </Message>
  );
}
