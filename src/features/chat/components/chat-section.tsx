'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { Tool } from 'ai';
import { ChatMessage } from '../hooks/use-aios-chat';
import { ChatSectionHeader } from './chat-header';
import { ChatSectionInput } from './chat-input';
import { MessageItem } from './message-item';
import { Agent, AgentContent, AgentHeader, AgentInstructions, AgentTools, AgentTool } from '@/components/agent/agent';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { TML_SYSTEM_PROMPT } from '@/services/prompts/tml-system';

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

interface ChatSectionProps {
  messages: ChatMessage[];
  viewMode?: 'normal' | 'raw' | 'json' | 'agent';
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
    atomicTML?: string;
    subAgentPool?: Array<{
      name: string;
      requestMessages: Array<{ role: string; content: string; name?: string }>;
      responseRaw: string;
      responseParsed?: any;
    }>;
  } | null;
  onViewModeChange: (mode: 'normal' | 'raw' | 'json' | 'agent') => void;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: () => void;
  isLoading: boolean;
  error: string | null;
}

export function ChatSection({
  messages,
  viewMode = 'normal',
  contextPool,
  onViewModeChange,
  inputValue,
  onInputChange,
  onSend,
  isLoading,
  error,
}: ChatSectionProps) {
  const isRawMode = viewMode === 'raw';
  const isJsonMode = viewMode === 'json';
  const isAgentMode = viewMode === 'agent';

  const agentCapabilities = {
    name: 'AIOS Kernel',
    version: 'v1.0.2-perception',
    model: 'Pro/MiniMaxAI/MiniMax-M2.1',
    instructions: 'You are the AIOS Kernel controlling a 30x20 terminal. Missions: Operate terminal via TML, maintain perception loop, and manage metabolic efficiency.',
    tools: [
      {
        name: 'UPDATE_UI',
        description: 'Update the terminal UI with a new VDOM tree (Box, Text, Stack, etc.)',
        jsonSchema: {
          type: 'object',
          properties: {
            root: { type: 'object', description: 'VDOM root node' },
            focusedId: { type: 'string' }
          }
        }
      },
      {
        name: 'EXEC_SYS',
        description: 'Execute system commands (clear, echo, navigate, set_context)',
        jsonSchema: {
          type: 'object',
          properties: {
            command: { type: 'string' },
            args: { type: 'array', items: { type: 'string' } }
          }
        }
      }
    ]
  };

  return (
    <div className="w-full h-full flex flex-col bg-white overflow-hidden font-mono">
      <ChatSectionHeader 
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
      />
      
      <Conversation className="flex-1 overflow-y-auto px-6">
        <ConversationContent>
          {isRawMode && (
            <div className="max-w-3xl mx-auto w-full pt-6 pb-2">
              <Tabs defaultValue="god-agent" className="w-full">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-[10px] text-zinc-300 uppercase tracking-widest font-bold">Prompt_Buffer_Inspector</div>
                  <TabsList variant="line" className="h-6 bg-transparent p-0 gap-4">
                    <TabsTrigger value="god-agent" className="text-[9px] px-0 uppercase font-mono tracking-tighter h-full">GODAgent</TabsTrigger>
                    {contextPool?.subAgentPool?.map(sub => (
                      <TabsTrigger key={sub.name} value={sub.name.toLowerCase()} className="text-[9px] px-0 uppercase font-mono tracking-tighter h-full">
                        {sub.name}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </div>

                <TabsContent value="god-agent" className="mt-0 focus-visible:outline-none">
                  <div className="bg-zinc-50 border border-zinc-100 rounded p-4 font-mono text-[11px] text-zinc-400">
                    <div className="text-[9px] uppercase tracking-widest font-bold mb-2 text-zinc-300 border-b border-zinc-100 pb-1">
                      [SYSTEM_PROMPT_BUFFER]
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed">
                      {(contextPool?.requestMessages?.find(m => m.role === 'system')?.content as string) || TML_SYSTEM_PROMPT}
                    </div>
                  </div>
                </TabsContent>

                {contextPool?.subAgentPool?.map(sub => (
                  <TabsContent key={sub.name} value={sub.name.toLowerCase()} className="mt-0 focus-visible:outline-none">
                    <div className="bg-zinc-50 border border-zinc-100 rounded p-4 font-mono text-[11px] text-zinc-400">
                      <div className="text-[9px] uppercase tracking-widest font-bold mb-2 text-zinc-300 border-b border-zinc-100 pb-1">
                        [{sub.name.toUpperCase()}_PROMPT_BUFFER]
                      </div>
                      <div className="whitespace-pre-wrap leading-relaxed">
                        {sub.requestMessages.find(m => m.role === 'system')?.content || ''}
                      </div>
                    </div>
                  </TabsContent>
                ))}
              </Tabs>
            </div>
          )}

          {isAgentMode ? (
            <div className="py-8 max-w-3xl mx-auto w-full">
              <Agent className="border-zinc-200 shadow-sm bg-zinc-50/50">
                <AgentHeader
                  model={agentCapabilities.model}
                  name={agentCapabilities.name}
                />
                <AgentContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] text-zinc-400 uppercase tracking-widest font-semibold">
                      Agent Capabilities & Manifest
                    </div>
                    <Badge variant="secondary" className="text-[9px] h-5 px-2">
                      {agentCapabilities.version.toUpperCase()}
                    </Badge>
                  </div>

                  <AgentInstructions>
                    {agentCapabilities.instructions}
                  </AgentInstructions>

                  <AgentTools type="multiple" defaultValue={['UPDATE_UI']}>
                    {agentCapabilities.tools.map((tool) => (
                      <AgentTool 
                        key={tool.name} 
                        value={tool.name}
                        tool={tool as unknown as Tool}
                      />
                    ))}
                  </AgentTools>

                  <div className="pt-2 border-t border-zinc-100 flex justify-between items-center">
                    <div className="text-[9px] text-zinc-400 font-mono">
                      CORE_RUNTIME: ACTIVE
                    </div>
                    <div className="text-[9px] text-zinc-400 font-mono">
                      TPU_ACCELERATION: ENABLED
                    </div>
                  </div>
                </AgentContent>
              </Agent>
            </div>
          ) : isJsonMode ? (
            <div className="py-8 max-w-3xl mx-auto w-full">
              <Tabs defaultValue="god-agent" className="w-full">
                <div className="flex items-center justify-between mb-4 border-b border-zinc-100 pb-2">
                  <div className="text-[10px] text-zinc-300 uppercase tracking-widest font-bold">Context_Pool_Inspector</div>
                  <TabsList variant="line" className="h-6 bg-transparent p-0 gap-4">
                    <TabsTrigger value="god-agent" className="text-[9px] px-0 uppercase font-mono tracking-tighter h-full">GODAgent</TabsTrigger>
                    {contextPool?.subAgentPool?.map(sub => (
                      <TabsTrigger key={sub.name} value={sub.name.toLowerCase()} className="text-[9px] px-0 uppercase font-mono tracking-tighter h-full">
                        {sub.name}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </div>

                <TabsContent value="god-agent" className="mt-0 focus-visible:outline-none">
                  <pre className="text-zinc-400 text-[10px] leading-relaxed overflow-auto max-h-[70vh] bg-zinc-50/50 p-4 rounded border border-zinc-100/50">
                    {JSON.stringify({
                      requestMessages: contextPool?.requestMessages?.map(m => ({
                        role: (m as any).name || m.role,
                        content: m.content
                      })),
                      responseRaw: contextPool?.responseRaw,
                      responseFrame: contextPool?.responseFrame
                    }, null, 2)}
                  </pre>
                </TabsContent>

                {contextPool?.subAgentPool?.map(sub => (
                  <TabsContent key={sub.name} value={sub.name.toLowerCase()} className="mt-0 focus-visible:outline-none">
                    <pre className="text-zinc-400 text-[10px] leading-relaxed overflow-auto max-h-[70vh] bg-zinc-50/50 p-4 rounded border border-zinc-100/50">
                      {JSON.stringify({
                        subAgent: sub.name,
                        requestMessages: sub.requestMessages.map(m => ({
                          role: m.name || m.role,
                          content: m.content
                        })),
                        responseRaw: sub.responseRaw,
                        responseParsed: sub.responseParsed
                      }, null, 2)}
                    </pre>
                  </TabsContent>
                ))}
              </Tabs>
            </div>
          ) : (
            <div className="flex flex-col min-h-full py-4 max-w-3xl mx-auto w-full">
              <div className="space-y-1">
                {messages.map((msg) => (
                  <MessageItem 
                    key={msg.id} 
                    message={msg} 
                    isRawMode={isRawMode} 
                  />
                ))}
              </div>
              
              {isLoading && (
                <div className="py-4 text-[10px] text-zinc-300 animate-pulse">
                  SYSTEM_BUSY...
                </div>
              )}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="max-w-3xl mx-auto w-full border-t border-zinc-50">
        <ChatSectionInput 
          value={inputValue}
          onChange={onInputChange}
          onSend={onSend}
          isLoading={isLoading}
          error={error}
        />
      </div>
    </div>
  );
}
