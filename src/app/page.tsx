"use client";

import React, { useState, useEffect } from "react";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  isToolUIPart,
  getToolName,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  ShieldAlert, 
  Check, 
  X, 
  Zap, 
  Database, 
  Activity, 
  FileCode, 
  Terminal as TerminalIcon,
  Cpu
} from "lucide-react";

export default function GodEyePage() {
  const [vramContent, setVramContent] = useState("");
  const [metrics, setMetrics] = useState({
    energy: "100.0%",
    entropy: "0.0%",
    status: "ACTIVE",
    tools: [] as string[]
  });
  const [files, setFiles] = useState<string[]>([]);
  const [logs, setLogs] = useState<string[]>([]);

  const [input, setInput] = useState("");
  const { messages, sendMessage, addToolApprovalResponse, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
  });

  // REAL-TIME MONITORING POLLING
  useEffect(() => {
    const fetchState = async () => {
      try {
        const res = await fetch('/api/host');
        const data = await res.json();
        setVramContent(data.vram);
        setMetrics({
          energy: data.metrics.remainingEnergy.toFixed(1) + "%",
          entropy: data.metrics.entropyLevel.toFixed(1) + "%",
          status: data.metrics.lifeStatus,
          tools: data.tools
        });
        setFiles(data.files);
        if (data.logs.length > 0) {
          setLogs(prev => [...prev, ...data.logs].slice(-50));
        }
      } catch (e) {
        console.error("Monitor Sync Failed", e);
      }
    };

    fetchState();
    const interval = setInterval(fetchState, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <main className="flex h-screen w-full bg-[#f8f9fa] text-slate-800 overflow-hidden font-mono">
      {/* LEFT: THE PHYSICAL WORLD MONITOR */}
      <section className="flex flex-col border-r border-slate-200 bg-[#ffffff] w-[480px] shrink-0 overflow-y-auto custom-scrollbar">
        <div className="p-6 space-y-8">
          {/* HEADER */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2">
              <div className="size-2 bg-blue-600 rounded-full animate-pulse shadow-[0_0_8px_rgba(37,99,235,0.4)]" />
              <h1 className="text-xs font-bold tracking-[0.2em] uppercase text-blue-600">AIOS_MONITOR_v1.0</h1>
            </div>
            <Badge variant="outline" className="text-[9px] border-slate-200 text-slate-400">
              SYS_OK
            </Badge>
          </div>

          {/* VRAM PROJECTION PANEL */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
              <Activity className="size-3" />
              VRAM_VISUALIZATION (30x20)
            </div>
            <div className="relative inline-block border-4 border-slate-100 rounded-sm overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.08)] bg-white">
              {/* Scanline Effect Overlay */}
              <div className="absolute inset-0 pointer-events-none z-10 opacity-[0.01] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]" />
              <TerminalScreen 
                content={vramContent} 
                width={30} 
                height={20} 
                className="bg-white border-none shadow-none"
              />
            </div>
          </div>

          {/* METRICS GRID */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 border border-slate-100 p-3 rounded-md">
              <div className="text-[9px] text-slate-400 uppercase mb-1">Metabolic_Energy</div>
              <div className="text-lg font-bold text-green-600 drop-shadow-[0_0_5px_rgba(22,163,74,0.1)]">{metrics.energy}</div>
              <div className="w-full bg-slate-200 h-1 mt-2 rounded-full overflow-hidden">
                <div className="bg-green-600 h-full transition-all duration-1000" style={{ width: metrics.energy }} />
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-100 p-3 rounded-md">
              <div className="text-[9px] text-slate-400 uppercase mb-1">System_Entropy</div>
              <div className="text-lg font-bold text-orange-600 drop-shadow-[0_0_5px_rgba(234,88,12,0.1)]">{metrics.entropy}</div>
              <div className="w-full bg-slate-200 h-1 mt-2 rounded-full overflow-hidden">
                <div className="bg-orange-600 h-full transition-all duration-1000" style={{ width: metrics.entropy }} />
              </div>
            </div>
          </div>

          {/* TERRITORY EXPLORER */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
              <Database className="size-3" />
              Civilization_Territory
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-md p-2 max-h-40 overflow-y-auto scrollbar-hide">
              {files.length === 0 ? (
                <div className="text-[10px] text-slate-400 py-4 text-center italic">Territory is vacant</div>
              ) : (
                <div className="grid grid-cols-1 gap-1">
                  {files.map(f => (
                    <div key={f} className="flex items-center gap-2 px-2 py-1.5 hover:bg-white rounded transition-colors group border border-transparent hover:border-slate-100 shadow-sm shadow-transparent hover:shadow-slate-200/50">
                      <FileCode className="size-3 text-blue-600/50 group-hover:text-blue-600" />
                      <span className="text-[11px] text-slate-600 group-hover:text-slate-900">{f}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* PHYSICAL LOGS */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
              <TerminalIcon className="size-3" />
              Physical_Event_Log
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-md p-3 font-mono text-[9px] h-32 overflow-y-auto flex flex-col-reverse gap-1 shadow-inner">
              {[...logs].reverse().map((log, i) => (
                <div key={i} className="text-slate-600 border-l border-slate-200 pl-2 py-0.5">
                  <span className="text-slate-400 mr-2">[{new Date().toLocaleTimeString()}]</span>
                  <span className={log.includes('SUCCESS') ? "text-blue-600 font-bold" : "text-slate-600"}>{log}</span>
                </div>
              ))}
              {logs.length === 0 && <div className="text-slate-400 italic">No events detected...</div>}
            </div>
          </div>
        </div>
      </section>

      {/* RIGHT: THE CONSCIOUSNESS FLOW (CHAT) */}
      <section className="flex flex-1 flex-col h-full bg-[#fcfcfc]">
        {/* AGENT STATUS HEADER */}
        <header className="border-b border-slate-200 bg-white/80 backdrop-blur-xl z-20">
          <div className="flex items-center justify-between px-6 py-4">
            <div className="flex items-center gap-4">
              <div className="size-10 rounded bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/10">
                <Cpu className="text-white size-6" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-blue-600 uppercase tracking-widest leading-none mb-1">Host_Agent</div>
                <h2 className="text-sm font-bold text-slate-900 tracking-tight leading-none uppercase">GOD_CONSCIOUSNESS // <span className="text-slate-400">M2.1</span></h2>
              </div>
            </div>
            
            <div className="flex gap-4 border-l border-slate-200 pl-6 h-10 items-center">
              <div className="text-right">
                <div className="text-[8px] text-slate-400 uppercase font-bold tracking-tighter">Tools_Count</div>
                <div className="text-xs font-bold text-slate-700">{metrics.tools.length}</div>
              </div>
              <div className="text-right">
                <div className="text-[8px] text-slate-400 uppercase font-bold tracking-tighter">Life_State</div>
                <div className={`text-xs font-bold ${metrics.status === 'ACTIVE' ? 'text-green-600' : 'text-red-600'}`}>{metrics.status}</div>
              </div>
            </div>
          </div>
        </header>

        {/* MESSAGE STREAM */}
        <ScrollArea className="flex-1">
          <div className="max-w-3xl mx-auto px-8 py-12 space-y-12 pb-32">
            {messages.length === 0 && (
              <div className="h-[40vh] flex flex-col items-center justify-center text-center opacity-40 space-y-6">
                <div className="size-16 border-2 border-dashed border-slate-300 rounded-full flex items-center justify-center animate-[spin_10s_linear_infinite]">
                   <Zap className="size-8 text-slate-400" />
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-mono tracking-[0.5em] uppercase text-blue-600">Initiate Dimensional Bridge</p>
                  <p className="text-[10px] text-slate-400 italic">Ready for consciousness injection</p>
                </div>
              </div>
            )}
            
            {messages.map((m) => (
              <div key={m.id} className={`group flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`flex items-center gap-2 mb-2 text-[9px] font-bold uppercase tracking-widest ${m.role === 'user' ? 'text-blue-600' : 'text-slate-400'}`}>
                   {m.role === 'user' ? 'Dimension_02' : 'Dimension_01'} 
                   <span className="opacity-40">//</span>
                   {new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                </div>
                
                <div className={`max-w-[90%] rounded-lg p-4 border transition-all duration-300 ${
                  m.role === 'user' 
                  ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-500/20' 
                  : 'bg-white border-slate-200 text-slate-700 shadow-sm hover:shadow-md transition-shadow'
                }`}>
                  {m.parts.map((part, index) => {
                    if (part.type === 'text') {
                      return <div key={index} className="text-sm leading-relaxed whitespace-pre-wrap">{part.text}</div>;
                    }

                    if (isToolUIPart(part)) {
                      const toolName = getToolName(part);
                      const toolCallId = part.toolCallId;

                      if (part.state === "approval-requested") {
                        return (
                          <div key={toolCallId} className="mt-4 border border-blue-200 rounded bg-blue-50 overflow-hidden">
                            <div className="bg-blue-600 text-white px-3 py-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                              <div className="flex items-center gap-2">
                                <ShieldAlert className="size-3" />
                                Intervention_Required
                              </div>
                              <span className="bg-white/20 px-1 rounded">AUTH_PENDING</span>
                            </div>
                            <div className="p-4 space-y-4">
                              <div className="space-y-1">
                                <div className="text-[10px] text-blue-600/60 uppercase font-bold">Action_Type</div>
                                <div className="text-sm font-bold text-blue-900 uppercase tracking-tight">{toolName}</div>
                              </div>
                              <div className="space-y-1">
                                <div className="text-[10px] text-blue-600/60 uppercase font-bold">Parameters</div>
                                <pre className="text-[10px] bg-white border border-blue-100 p-3 rounded overflow-x-auto font-mono text-blue-800">
                                  {JSON.stringify(part.input, null, 2)}
                                </pre>
                              </div>
                              <div className="flex gap-2 pt-2">
                                <Button 
                                  size="sm" 
                                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-9 px-6"
                                  onClick={() =>
                                    addToolApprovalResponse({
                                      id: part.approval.id,
                                      approved: true,
                                    })
                                  }
                                >
                                  <Check className="mr-2 size-4" /> AUTHORIZE
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="ghost" 
                                  className="text-slate-500 hover:text-red-600 hover:bg-red-50 h-9"
                                  onClick={() =>
                                    addToolApprovalResponse({
                                      id: part.approval.id,
                                      approved: false,
                                    })
                                  }
                                >
                                  <X className="mr-2 size-4" /> DENY_REQUEST
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div key={toolCallId} className="mt-4 border border-slate-100 bg-slate-50/50 rounded p-3 flex items-center justify-between group/tool">
                           <div className="flex items-center gap-3">
                              <div className={`size-2 rounded-full ${part.state === 'output-available' ? 'bg-green-500' : 'bg-blue-500 animate-pulse'}`} />
                              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{toolName}</div>
                           </div>
                           <div className="text-[9px] text-slate-400 font-mono group-hover/tool:text-slate-600 transition-colors">
                              {part.state === 'output-available' ? 'EXEC_SUCCESS' : 'BUSY...'}
                           </div>
                        </div>
                      );
                    }
                    return null;
                  })}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        {/* INPUT: THE CREATOR'S VOICE */}
        <footer className="p-8 bg-white border-t border-slate-200 shadow-[0_-4px_20px_rgba(0,0,0,0.03)]">
          <div className="max-w-3xl mx-auto relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-blue-600/5 to-indigo-600/5 rounded-lg blur opacity-0 group-focus-within:opacity-100 transition duration-500" />
            
            <div className="relative">
              <PromptInput
                onSubmit={(message, e) => {
                  e.preventDefault();
                  if (!message.text.trim() && message.files.length === 0) return;
                  sendMessage({ text: message.text, files: message.files });
                  setInput("");
                }}
              >
                <PromptInputBody className="bg-slate-50 border-slate-200 rounded-t-lg focus-within:border-blue-500/50 focus-within:bg-white transition-all">
                  <PromptInputTextarea 
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="ENTER CONSCIOUSNESS COMMAND..." 
                    className="bg-transparent text-slate-800 placeholder:text-slate-300 min-h-[60px] text-sm"
                  />
                </PromptInputBody>
                <PromptInputFooter className="bg-white border-x border-b border-slate-200 rounded-b-lg p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <div className="size-1 bg-blue-600 rounded-full" />
                      <span className="text-[8px] font-bold text-slate-400 uppercase tracking-[0.3em]">Link_Secure</span>
                    </div>
                    <div className="h-3 w-px bg-slate-200" />
                    <span className="text-[8px] font-bold text-slate-400 uppercase tracking-[0.3em]">D02_Authorized</span>
                  </div>
                  <PromptInputSubmit
                    status={
                      status === "submitted" ? "submitted" : status === "streaming" ? "streaming" : "ready"
                    }
                    className="bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/20 transition-all hover:scale-105"
                  />
                </PromptInputFooter>
              </PromptInput>
            </div>
          </div>
        </footer>
      </section>

      {/* GLOBAL STYLES */}
      <style jsx global>{`
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #ffffff;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #f1f5f9;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #e2e8f0;
        }
      `}</style>
    </main>
  );
}