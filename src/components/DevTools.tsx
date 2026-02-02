"use client";

import { useState } from "react";
import { 
  Activity, 
  Settings, 
  Monitor
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChatMessage } from "@/components/ChatMessage";
import type { ModelMessage } from "ai";

interface DevToolsProps {
  content: string;
  messages: ModelMessage[];
  width: number;
  height: number;
  onRefresh: () => void;
  isLoading: boolean;
  latency?: number;
}

export function DevTools({
  content,
  messages,
  width,
  height,
  onRefresh,
  isLoading,
  latency,
}: DevToolsProps) {
  const [isOpen, setIsOpen] = useState(true);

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
          <span className="tracking-tight uppercase text-[10px]">Debug_Panel</span>
          <span className="text-zinc-400 font-normal opacity-50">v1.0.0</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-zinc-500 font-bold tracking-tighter">{latency ? `${latency}MS` : '---'}</span>
          <button
            onClick={() => setIsOpen(false)}
            className="hover:text-zinc-400 transition-colors font-bold"
          >
            [X]
          </button>
        </div>
      </div>

      <Tabs defaultValue="messages" className="flex-1 flex flex-col min-h-0 gap-0">
        <div className="px-2 bg-zinc-50 border-b border-zinc-200">
          <TabsList variant="line" className="h-8 justify-start">
            <TabsTrigger 
              value="messages" 
              className="text-[9px] font-bold uppercase"
            >
              Messages
            </TabsTrigger>
            <TabsTrigger 
              value="env" 
              className="text-[9px] font-bold uppercase"
            >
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
        <TabsContent value="messages" className="flex-1 min-h-0 m-0 p-0 border-none outline-none data-[state=inactive]:hidden">
          <ScrollArea className="h-full">
            <div className="divide-y divide-zinc-100">
              {messages.map((msg, i) => (
                <ChatMessage key={i} message={msg} />
              ))}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Env Tab */}
        <TabsContent value="env" className="flex-1 min-h-0 m-0 p-4 space-y-6 border-none outline-none data-[state=inactive]:hidden">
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
              {isLoading ? "Executing..." : "Regenerate_UI"}
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 font-bold text-zinc-400 uppercase tracking-widest text-[9px]">
              <Monitor className="w-3 h-3" />
              State
            </div>
            <div className="grid grid-cols-2 gap-px bg-zinc-200 border border-zinc-200">
              <div className="bg-white p-2">
                <div className="text-zinc-400 uppercase text-[8px] mb-1">Grid</div>
                <div className="font-bold">{width}x{height}</div>
              </div>
              <div className="bg-white p-2">
                <div className="text-zinc-400 uppercase text-[8px] mb-1">Buffer</div>
                <div className="font-bold">{content.length}b</div>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* Payload Tab */}
        <TabsContent value="payload" className="flex-1 min-h-0 m-0 p-0 border-none outline-none data-[state=inactive]:hidden">
          <ScrollArea className="h-full bg-zinc-50 font-mono">
            <div className="p-3 text-[9px] leading-tight text-zinc-500 whitespace-pre">
              {content}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>

      {/* Minimal Status Bar */}
      <div className="px-3 py-1 bg-zinc-900 text-zinc-500 border-t border-zinc-800 flex items-center justify-between shrink-0 text-[8px] uppercase tracking-tighter">
        <div className="flex items-center gap-2">
          <span className={cn(isLoading ? "text-amber-500" : "text-emerald-500")}>
            ● {isLoading ? 'BUSY' : 'READY'}
          </span>
          <span className="opacity-50">|</span>
          <span>Buffer_Flush_OK</span>
        </div>
        <div className="font-bold text-zinc-400">
          AIOS_KRNL_30X20
        </div>
      </div>
    </div>
  );
}
