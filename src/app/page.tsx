"use client";

import React, { useState } from "react";
import { TerminalScreen } from "@/components/TerminalScreen";
import { 
  Agent, 
  AgentHeader, 
} from "@/components/ai-elements/agent";
import { 
  Message, 
  MessageContent, 
  MessageResponse 
} from "@/components/ai-elements/message";
import { 
  PromptInput, 
  PromptInputBody, 
  PromptInputTextarea, 
  PromptInputFooter, 
  PromptInputSubmit 
} from "@/components/ai-elements/prompt-input";
import { ScrollArea } from "@/components/ui/scroll-area";

export default function GodEyePage() {
  // These states will be updated by the AI SDK connector later
  const [vramContent, setVramContent] = useState("");
  const [messages, setMessages] = useState<any[]>([]);
  const [metrics, setMetrics] = useState({
    energy: "100%",
    entropy: "0%",
    status: "ACTIVE",
    tools: [] as string[]
  });

  const handleSubmit = async (message: { text: string }) => {
    // This is where the AI integration will happen
    // For now, it just adds the user message to the flow
    setMessages(prev => [...prev, { role: "user", content: message.text }]);
    console.log("Sent to GOD:", message.text);
  };

  return (
    <main className="flex h-screen w-full bg-background overflow-hidden">
      {/* LEFT: THE PHYSICAL WORLD (30x20 VRAM) */}
      <section className="flex flex-col items-center justify-center border-r bg-muted/20 p-8 min-w-[450px]">
        <div className="space-y-6">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-mono font-bold tracking-tighter uppercase opacity-70">
              VRAM_PROJECTION // Grid 30x20
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono animate-pulse text-green-500">LIVE</span>
              <div className="size-1.5 rounded-full bg-green-500" />
            </div>
          </div>
          
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-blue-500 to-cyan-500 rounded blur opacity-25 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
            <TerminalScreen 
              content={vramContent} 
              width={30} 
              height={20} 
              className="relative shadow-2xl scale-110 origin-top bg-white"
            />
          </div>

          <div className="pt-12 space-y-3 font-mono text-[9px] text-muted-foreground uppercase tracking-widest border-t border-muted-foreground/20">
            <div className="flex justify-between">
              <span>Host_Authority</span>
              <span className="text-foreground">Enforced</span>
            </div>
            <div className="flex justify-between">
              <span>Dimensional_Barrier</span>
              <span className="text-foreground">Isolated</span>
            </div>
            <div className="flex justify-between">
              <span>Physical_Law</span>
              <span className="text-foreground">Immutable</span>
            </div>
          </div>
        </div>
      </section>

      {/* RIGHT: THE CONSCIOUSNESS FLOW */}
      <section className="flex flex-1 flex-col h-full bg-background">
        {/* AGENT STATUS HEADER */}
        <header className="border-b bg-muted/5 backdrop-blur-sm z-10">
          <Agent className="border-none rounded-none shadow-none bg-transparent">
            <AgentHeader name="GOD-01" model="MiniMax-M2.1" />
            <div className="px-4 pb-4 flex gap-6">
              <div className="flex flex-col">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter">Energy</span>
                <span className="text-xs font-mono">{metrics.energy}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter">Entropy</span>
                <span className="text-xs font-mono">{metrics.entropy}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter">Status</span>
                <span className="text-xs font-mono text-green-600">{metrics.status}</span>
              </div>
              <div className="flex flex-col flex-1">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter">Evolved_Tools</span>
                <span className="text-xs font-mono truncate">
                  {metrics.tools.length > 0 ? metrics.tools.join(", ") : "NONE"}
                </span>
              </div>
            </div>
          </Agent>
        </header>

        {/* MESSAGE STREAM */}
        <ScrollArea className="flex-1 px-4 py-8">
          <div className="max-w-2xl mx-auto space-y-10 pb-20">
            {messages.length === 0 && (
              <div className="h-[50vh] flex flex-col items-center justify-center text-center opacity-10 space-y-4">
                <div className="size-12 border-2 border-dashed rounded-full animate-spin" />
                <p className="text-xs font-mono tracking-[0.3em] uppercase">Awaiting Dimensional Interaction</p>
              </div>
            )}
            {messages.map((m, i) => (
              <Message key={i} from={m.role} className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                <MessageContent className={m.role === 'user' ? "bg-blue-50 border-blue-100" : ""}>
                  <MessageResponse>{m.content}</MessageResponse>
                </MessageContent>
              </Message>
            ))}
          </div>
        </ScrollArea>

        {/* INPUT: THE CREATOR'S VOICE */}
        <footer className="p-6 border-t bg-muted/10 backdrop-blur-md">
          <div className="max-w-2xl mx-auto">
            <PromptInput onSubmit={handleSubmit}>
              <PromptInputBody>
                <PromptInputTextarea 
                  placeholder="Insert consciousness trigger..." 
                  className="bg-background/50 border-muted focus-visible:ring-blue-500/30"
                />
              </PromptInputBody>
              <PromptInputFooter className="pt-2">
                <div className="flex items-center gap-2">
                  <div className="size-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                  <span className="text-[9px] font-mono font-bold text-muted-foreground uppercase tracking-widest">
                    Dimension_02_Authority
                  </span>
                </div>
                <PromptInputSubmit className="bg-blue-600 hover:bg-blue-700 text-white" />
              </PromptInputFooter>
            </PromptInput>
          </div>
        </footer>
      </section>
    </main>
  );
}
