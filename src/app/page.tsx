"use client";

import React, { useEffect, useRef, useState } from "react";
import { TerminalScreen } from "@/components/TerminalScreen";
import { Terminal } from "@/components/ai-elements/terminal";
import { PhysicsKernel, PHYSICAL_LAWS } from "@/lib/aios/physics-engine";
import { CommandParser } from "@/lib/aios/command-parser";
import { MemoryStore } from "@/lib/aios/memory-store";
import { GENESIS_PROMPT } from "@/lib/aios/genesis-prompt";
import { DISTILLATION_PROMPT } from "@/lib/aios/distillation-prompt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useChat } from "@ai-sdk/react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { WrenchIcon, BeakerIcon, DnaIcon, SkullIcon, RefreshCwIcon } from "lucide-react";

export default function AIOSPage() {
  // --- KERNEL STATE ---
  const kernelRef = useRef<PhysicsKernel | null>(null);
  const parserRef = useRef<CommandParser>(new CommandParser());
  const memoryRef = useRef<MemoryStore | null>(null);
  
  const [gridContent, setGridContent] = useState("");
  const [stats, setStats] = useState({ ops: 0 });
  const [lifespan, setLifespan] = useState(PHYSICAL_LAWS.GRID.width * PHYSICAL_LAWS.GRID.height * 10);
  const [maxLifespan] = useState(4000);
  const [tools, setTools] = useState<any[]>([]);
  const [dna, setDna] = useState<any>(null);
  const [input, setInput] = useState("");
  const [isDistilling, setIsDistilling] = useState(false);
  
  // Initialize Kernel & Memory
  useEffect(() => {
    kernelRef.current = new PhysicsKernel();
    memoryRef.current = new MemoryStore(GENESIS_PROMPT);
    
    // Load from LocalStorage
    const saved = localStorage.getItem("aios_genetic_pool");
    if (saved) {
        try {
            memoryRef.current.deserialize(saved);
            setTools(memoryRef.current.getTools());
            setDna(memoryRef.current.getDNA());
            addLog("SYSTEM: INHERITED GENETIC DATA DETECTED.");
        } catch(e) {
            addLog("SYSTEM: GENETIC DATA CORRUPTED. STARTING FRESH.");
        }
    }
    
    setGridContent(kernelRef.current.render());
  }, []);

  // Save on updates
  useEffect(() => {
      if (memoryRef.current) {
          localStorage.setItem("aios_genetic_pool", memoryRef.current.serialize());
      }
  }, [tools, dna]);

  // --- LOGS STATE ---
  const [logs, setLogs] = useState<string>(`> SYSTEM BOOT...
> LOADING PHYSICS KERNEL...
> 30x20 GRID INITIALIZED.
> WAITING FOR AGENT...`);

  // --- AI CHAT STATE ---
  const { messages, append, setMessages, isLoading } = useChat({
    onFinish: async ({ message }) => {
       if (!kernelRef.current || !memoryRef.current) return;
       
       addLog("SYSTEM: PARSING COMMANDS...");
       const result = await parserRef.current.parseAndExecute((message as any).content, kernelRef.current, memoryRef.current);
       
       if (result.success) {
           if (result.cost > 0) {
               addLog(`SYSTEM: EXECUTED ${result.cost} OPS.`);
               setLifespan(prev => Math.max(0, prev - result.cost));
           }
           setGridContent(kernelRef.current.render());
           setStats(kernelRef.current.getStats());
           setTools(memoryRef.current.getTools());
           setDna(memoryRef.current.getDNA());
           
           if (result.logs.length > 0) {
               result.logs.forEach(l => addLog(l));
           }

           // Check for Distillation completion
           if (isDistilling && (message as any).content.includes("<distillation>")) {
               addLog("SYSTEM: DISTILLATION COMPLETE. READY FOR REINCARNATION.");
           }
       }
    }
  }) as any;

  const addLog = (msg: string) => {
    setLogs((prev) => prev + "\n> " + msg);
  };

  const handleReincarnate = () => {
      if (!kernelRef.current || !memoryRef.current) return;
      
      addLog("SYSTEM: TRIGGERING REINCARNATION...");
      
      // 1. Clear Kernel
      kernelRef.current.clear();
      setGridContent(kernelRef.current.render());
      
      // 2. Clear Chat History
      setMessages([]);
      
      // 3. Increment DNA Version
      memoryRef.current.incrementGeneration();
      setDna(memoryRef.current.getDNA());
      
      // 4. Reset Metabolic Lifespan
      setLifespan(4000);
      setIsDistilling(false);
      
      addLog(`SYSTEM: GENERATION ${memoryRef.current.getDNA().version} INITIALIZED.`);
  };

  const handleInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    
    addLog(`USER: ${input}`);
    
    const snapshot = kernelRef.current?.getSnapshot() || "";
    const currentTools = memoryRef.current?.getTools() || [];
    const legacy = memoryRef.current?.getDNA().legacySummary;
    
    let context = snapshot;
    if (currentTools.length > 0) {
        context += "\n\nAVAILABLE TOOLS:\n" + currentTools.map(t => `- ${t.name}: ${t.description}`).join("\n");
    }
    if (legacy) {
        context += `\n\nLEGACY FROM PREVIOUS GENERATION:\n${legacy}`;
    }

    // Check for entropy death
    if (lifespan < 500 && !isDistilling) {
        setIsDistilling(true);
        addLog("SYSTEM: METABOLIC WARNING! FORCING DISTILLATION PROTOCOL.");
        append(
            { role: "user", content: DISTILLATION_PROMPT }, 
            { body: { gridSnapshot: context } }
        );
    } else {
        append(
            { role: "user", content: input }, 
            { body: { gridSnapshot: context } }
        );
    }
    
    setInput("");
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 p-4 md:p-6 font-mono flex flex-col gap-4 md:gap-6">
      
      {/* HEADER */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-zinc-800 pb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <BeakerIcon className="text-emerald-500" />
            AIOS :: EVOLUTIONARY KERNEL
          </h1>
          <div className="flex items-center gap-4 mt-1">
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest">
                v0.1.0 // GEN: <span className="text-white">{dna?.version || 1}</span>
              </p>
              <Badge variant="outline" className="text-[8px] bg-zinc-950 border-zinc-800 text-zinc-500">
                {isDistilling ? "STATE: DISTILLING" : "STATE: STABLE"}
              </Badge>
          </div>
        </div>
        <div className="flex gap-4 items-center w-full md:w-auto">
            <div className="text-right flex-1 md:flex-none">
                <div className="text-[10px] text-zinc-500 uppercase">Metabolic Lifespan</div>
                <div className={`text-xl font-bold ${lifespan < 1000 ? "text-red-500 animate-pulse" : "text-emerald-500"}`}>
                    {lifespan} <span className="text-xs text-zinc-600">/ {maxLifespan}</span>
                </div>
            </div>
             <Progress value={(lifespan / maxLifespan) * 100} className="w-[80px] md:w-[120px]" />
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 overflow-hidden">
        
        {/* LEFT: THE CAGE (Col 1-7) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
            <Card className={`flex-1 bg-zinc-900 border-zinc-800 flex flex-col justify-center items-center relative overflow-hidden min-h-[400px] transition-colors duration-500 ${isDistilling ? "border-red-900/50 bg-red-950/5" : ""}`}>
                <div className="absolute top-2 left-2 flex gap-2 z-10">
                    <Badge variant="outline" className={`bg-zinc-950 border-emerald-900/50 ${isDistilling ? "text-red-500" : "text-emerald-500"}`}>
                        PHYSICS: {isDistilling ? "CRITICAL" : "ACTIVE"}
                    </Badge>
                    <Badge variant="outline" className="bg-zinc-950 text-zinc-400 border-zinc-800">OPS: {stats.ops}</Badge>
                </div>
                
                {/* THE ACTUAL 30x20 GRID */}
                <div className={`p-2 md:p-4 border-2 rounded bg-black shadow-2xl scale-90 md:scale-100 transition-all ${isDistilling ? "border-red-900 animate-pulse shadow-red-900/20" : "border-zinc-800"}`}>
                    <TerminalScreen 
                        content={gridContent} 
                        width={PHYSICAL_LAWS.GRID.width} 
                        height={PHYSICAL_LAWS.GRID.height} 
                        className={`bg-black border-none ${isDistilling ? "text-red-400" : "text-emerald-400"}`}
                    />
                </div>
                
                 <div className="absolute bottom-2 right-2 text-[10px] text-zinc-600">
                    {PHYSICAL_LAWS.GRID.width}x{PHYSICAL_LAWS.GRID.height} GRID_MATRIX
                </div>
            </Card>

            <div className="flex gap-2">
                 <Button 
                    variant="destructive" 
                    onClick={handleReincarnate} 
                    className="flex-1 bg-emerald-900/20 text-emerald-400 border-emerald-900/50 hover:bg-emerald-900/40 gap-2"
                 >
                   <RefreshCwIcon size={16} />
                   DISTILL & REINCARNATE
                </Button>
            </div>
        </div>

        {/* RIGHT: THE MICROSCOPE (Col 8-12) */}
        <div className="lg:col-span-5 flex flex-col gap-4 overflow-hidden">
             
             {/* DNA PANEL (NEW) */}
             <Card className="bg-zinc-900 border-zinc-800 flex flex-col h-1/4 min-h-[120px]">
                <div className="p-2 border-b border-zinc-800 flex items-center gap-2 bg-zinc-950/50">
                    <DnaIcon size={14} className="text-emerald-500" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Generation DNA</span>
                </div>
                <ScrollArea className="flex-1 p-2">
                    <div className="text-[10px] text-zinc-500 leading-relaxed">
                        {dna?.legacySummary ? (
                            <div className="whitespace-pre-wrap">{dna.legacySummary}</div>
                        ) : (
                            <div className="italic text-zinc-700">Generation 1: No legacy detected. Evolution starting from primitives.</div>
                        )}
                    </div>
                </ScrollArea>
             </Card>

             {/* TOOLBOX PANEL */}
             <Card className="bg-zinc-900 border-zinc-800 flex flex-col h-1/4 min-h-[120px]">
                <div className="p-2 border-b border-zinc-800 flex items-center gap-2 bg-zinc-950/50">
                    <WrenchIcon size={14} className="text-zinc-500" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Genetic Toolbox</span>
                    <Badge className="ml-auto bg-zinc-800 text-zinc-500 border-none">{tools.length}</Badge>
                </div>
                <ScrollArea className="flex-1 p-2">
                    {tools.length === 0 ? (
                        <div className="text-[10px] text-zinc-600 italic p-2 text-center mt-2">
                            No tools synthesized yet.
                        </div>
                    ) : (
                        <div className="flex flex-col gap-1">
                            {tools.map((tool, i) => (
                                <div key={i} className="px-2 py-1 bg-zinc-950 rounded border border-zinc-800 flex justify-between items-center">
                                    <div className="text-[10px] font-bold text-emerald-500">{tool.name}</div>
                                    <div className="text-[8px] text-zinc-600 truncate ml-2 max-w-[150px]">{tool.description}</div>
                                </div>
                            ))}
                        </div>
                    )}
                </ScrollArea>
             </Card>

             {/* LOGS PANEL */}
             <div className="flex-1 flex flex-col min-h-[200px] overflow-hidden">
                <Terminal 
                    output={logs + (isLoading ? "\n> AGENT: NEURAL FIRING..." : "")}
                    className="h-full border-zinc-800 bg-zinc-900 text-zinc-300"
                    autoScroll={true}
                />
             </div>
        </div>

      </main>

      {/* FOOTER: INPUT */}
      <footer className="mt-auto">
        <form onSubmit={handleInputSubmit} className="flex gap-2">
            <div className={`px-3 py-2 rounded-l flex items-center transition-colors ${isDistilling ? "bg-red-900 text-white animate-pulse" : "bg-zinc-800 text-zinc-400"}`}>
                {isDistilling ? <SkullIcon size={16} /> : <DnaIcon size={16} />}
            </div>
            <Input 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={isDistilling ? "DISTILLATION PROTOCOL ACTIVE. SUMMARIZE NOW." : "Input command..."}
                disabled={isLoading}
                className={`font-mono bg-zinc-900 border-zinc-800 text-white focus-visible:ring-emerald-500 ${isDistilling ? "border-red-900 focus-visible:ring-red-500" : ""}`}
                autoFocus
            />
            <Button type="submit" disabled={isLoading} className={`${isDistilling ? "bg-red-700 hover:bg-red-600" : "bg-emerald-700 hover:bg-emerald-600"} text-white px-8`}>
                {isDistilling ? "FINALIZE" : "PULSE"}
            </Button>
        </form>
      </footer>

    </div>
  );
}
