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
              <div className="bg-zinc-50 border border-zinc-100 rounded p-4 font-mono text-[11px] text-zinc-400">
                <div className="text-[9px] uppercase tracking-widest font-bold mb-2 text-zinc-300 border-b border-zinc-100 pb-1">
                  [SYSTEM_PROMPT_BUFFER]
                </div>
                <div className="whitespace-pre-wrap leading-relaxed">
                  {(contextPool?.requestMessages?.find(m => m.role === 'system')?.content as string) || TML_SYSTEM_PROMPT}
                </div>
              </div>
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

                  <AgentTools defaultValue={['UPDATE_UI']}>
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
              <pre className="text-zinc-400 text-[10px] leading-relaxed overflow-auto max-h-[70vh]">
                {JSON.stringify(contextPool ?? {}, null, 2)}
              </pre>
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
