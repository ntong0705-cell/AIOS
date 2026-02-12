'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { ChatMessage } from '../hooks/use-aios-chat';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const Conversation = dynamic(
  () => import('@/components/chat/conversation').then(mod => mod.Conversation),
  { ssr: false }
);

const ConversationContent = dynamic(
  () => import('@/components/chat/conversation').then(mod => mod.ConversationContent),
  { ssr: false }
);

const ConversationScrollButton = dynamic(
  () => import('@/components/chat/conversation').then(mod => mod.ConversationScrollButton),
  { ssr: false }
);

const Message = dynamic(
  () => import('@/components/chat/message').then(mod => mod.Message),
  { ssr: false }
);

const MessageContent = dynamic(
  () => import('@/components/chat/message').then(mod => mod.MessageContent),
  { ssr: false }
);

const MessageResponse = dynamic(
  () => import('@/components/chat/message').then(mod => mod.MessageResponse),
  { ssr: false }
);

const TMLRenderer = dynamic(
  () => import('@/components/terminal/tml-renderer').then(mod => mod.TMLRenderer),
  { ssr: false }
);

function formatTMLForDisplay(tml: string): string {
  if (!tml || !tml.includes('<')) return tml;

  const tokens = tml.match(/<\/?[^>]+>|[^<]+/g) || [];
  const lines: string[] = [];
  let depth = 0;

  for (const token of tokens) {
    const value = token.trim();
    if (!value) continue;

    const isTag = value.startsWith('<') && value.endsWith('>');
    const isClosing = isTag && value.startsWith('</');
    const isSelfClosing = isTag && value.endsWith('/>');

    if (isClosing) {
      depth = Math.max(0, depth - 1);
    }

    const indent = '  '.repeat(depth);
    lines.push(`${indent}${value}`);

    if (isTag && !isClosing && !isSelfClosing) {
      depth += 1;
    }
  }

  return lines.join('\n');
}

interface ChatSectionProps {
  messages: ChatMessage[];
  isRawMode: boolean;
  isJsonMode: boolean;
  rawStream?: string;
  jsonFrame?: {
    thought?: string;
    chat?: string;
    ui?: string;
  } | null;
  contextPool?: {
    requestMessages: Array<{
      role: string;
      content: unknown;
    }>;
    responseRaw: string;
    responseFrame?: {
      thought?: string;
      chat?: string;
      ui?: string;
      action?: Record<string, unknown>;
    };
  } | null;
  onToggleRaw: (val: boolean) => void;
  onToggleJson: (val: boolean) => void;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: () => void;
  isLoading: boolean;
  error: string | null;
}

export function ChatSection({
  messages,
  isRawMode,
  isJsonMode,
  rawStream,
  jsonFrame,
  contextPool,
  onToggleRaw,
  onToggleJson,
  inputValue,
  onInputChange,
  onSend,
  isLoading,
  error,
}: ChatSectionProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onSend();
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-white">
      <div className="h-[46px] px-8 border-b border-zinc-100 flex items-center justify-between bg-white shrink-0">
        <h2 className="text-[10px] font-mono text-zinc-300 uppercase tracking-[0.3em]">
          Log_Trace_Neural
        </h2>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-4">
            <Label htmlFor="json-mode" className="text-[9px] font-mono text-zinc-300 cursor-pointer uppercase tracking-tighter">Json_Stream</Label>
            <Switch 
              id="json-mode" 
              checked={isJsonMode} 
              onCheckedChange={onToggleJson}
              className="scale-[0.6] opacity-50 hover:opacity-100 transition-opacity"
            />
          </div>
          <div className="flex items-center gap-4">
            <Label htmlFor="raw-mode" className="text-[9px] font-mono text-zinc-300 cursor-pointer uppercase tracking-tighter">Raw_Data</Label>
            <Switch 
              id="raw-mode" 
              checked={isRawMode} 
              onCheckedChange={onToggleRaw}
              className="scale-[0.6] opacity-50 hover:opacity-100 transition-opacity"
            />
          </div>
        </div>
      </div>
      
      <Conversation className="flex-1 overflow-y-auto px-8">
        <ConversationContent>
          {isJsonMode ? (
            <div className="my-8 p-6 bg-zinc-50/50 text-zinc-500 font-mono text-[10px] leading-relaxed rounded-sm overflow-auto max-h-[70vh] whitespace-pre border border-zinc-100 selection:bg-zinc-100">
              {JSON.stringify(
                contextPool ?? {
                  requestMessages: [],
                  responseRaw: '',
                  responseFrame: null,
                },
                null,
                2
              )}
            </div>
          ) : (
            <div className="flex flex-col min-h-full py-4">
              {messages.length === 0 && (
                <div className="flex-1 flex flex-col items-center justify-center text-zinc-200 gap-2 py-32">
                  <span className="text-4xl grayscale opacity-20">⚡</span>
                  <p className="text-[10px] font-mono uppercase tracking-[0.2em]">Idle_System</p>
                </div>
              )}
              
              {messages.map((msg) => {
                const isTML = /<(Box|Stack|List|Text|Input|Ref)/i.test(msg.content);
                return (
                  <Message key={msg.id} from={msg.role} className="border-zinc-50">
                    <MessageContent className={isRawMode ? "w-full" : "min-h-[20px]"}>
                      {isRawMode ? (
                        <div className="font-mono text-[11px] leading-relaxed text-zinc-500 p-0 whitespace-pre-wrap break-words w-full">
                          {msg.role === 'assistant' ? (
                            (() => {
                              const thought = msg.frame?.thought ?? msg.reasoning ?? '';
                              const chat = msg.frame?.chat ?? msg.content ?? '';
                              const ui = msg.frame?.ui ?? '';
                              const action = msg.frame?.action ?? {};
                              const formattedUI = formatTMLForDisplay(ui);
                              const uiPreview = formattedUI.length > 5000
                                ? `${formattedUI.slice(0, 5000)}\n... [TRUNCATED]`
                                : formattedUI;
                              return (
                                <>
                                  <div className="text-zinc-400">[THOUGHT]</div>
                                  <div>{thought || '(empty)'}</div>
                                  <div className="mt-2 text-zinc-400">[CHAT]</div>
                                  <div>{chat || '(empty)'}</div>
                                  <div className="mt-2 text-zinc-400">[UI]</div>
                                  <div>{uiPreview || '(empty)'}</div>
                                  <div className="mt-2 text-zinc-400">[ACTION]</div>
                                  <div>{JSON.stringify(action, null, 2)}</div>
                                </>
                              );
                            })()
                          ) : (
                            msg.content
                          )}
                        </div>
                      ) : (
                        msg.role === 'user' || !isTML ? (
                          <div className={cn(
                            "font-mono text-[13px] leading-relaxed tracking-tight",
                            msg.role === 'user' ? "text-zinc-900 font-medium" : "text-zinc-600"
                          )}>
                            <MessageResponse>{msg.content || (msg.reasoning ? "*(Thinking...)*" : "*(UI Updated)*")}</MessageResponse>
                          </div>
                        ) : (
                          <TMLRenderer 
                            content={msg.content} 
                            className="p-0"
                          />
                        )
                      )}
                    </MessageContent>
                  </Message>
                );
              })}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {/* Command Prompt Input */}
      <div className="px-8 py-8 border-t border-zinc-100 bg-white">
        {error && (
          <div className="mb-6 text-[10px] text-red-500 font-mono flex items-center gap-2 opacity-80">
            <span className="font-bold">! ERR_SIGNAL:</span>
            <span>{error}</span>
          </div>
        )}
        <div className="relative flex items-center group">
          <span className="shrink-0 text-zinc-300 font-mono mr-4 select-none group-focus-within:text-zinc-900 transition-colors">
            $
          </span>
          <input
            type="text"
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            autoFocus
            placeholder={isLoading ? "processing..." : "system_input_required_"}
            className="flex-1 bg-transparent text-sm font-mono focus:outline-none text-zinc-800 placeholder:text-zinc-200 disabled:opacity-30"
          />
        </div>
      </div>
    </div>
  );
}
