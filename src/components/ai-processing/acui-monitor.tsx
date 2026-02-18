'use client';

import React from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDownIcon, BrainIcon, ActivityIcon, ZapIcon, InfoIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ACUIMonitorProps {
  intentTML?: string;
  atomicTML?: string;
  metrics?: {
    visualHeat?: number;
    pixelDensity?: number;
    energyCost?: number;
    usage?: {
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
      prompt_tokens_details?: {
        cached_tokens?: number;
      };
    };
  };
  isLoading?: boolean;
}

export function ACUIMonitor({ intentTML, atomicTML, metrics, isLoading }: ACUIMonitorProps) {
  const visualHeat = metrics?.visualHeat || 0;
  const pixelDensity = metrics?.pixelDensity || 0;
  const energyCost = metrics?.energyCost || 0;
  const cachedTokens = metrics?.usage?.prompt_tokens_details?.cached_tokens || 0;
  const optimizationRate = metrics?.usage?.prompt_tokens 
    ? (cachedTokens / metrics.usage.prompt_tokens * 100).toFixed(0) 
    : '0';

  return (
    <div className="flex flex-col h-full bg-white border-t border-zinc-100 font-mono">
      <Tabs defaultValue="intent" className="flex flex-col h-full">
        {/* Monitor Header with Tabs */}
        <div className="h-[40px] px-4 border-b border-zinc-100 flex items-center justify-between shrink-0 bg-zinc-50/30">
          <TabsList variant="line" className="h-full bg-transparent p-0 gap-6">
            <TabsTrigger value="intent" className="text-[9px] px-0 uppercase font-bold tracking-widest h-full flex items-center gap-1.5 data-[state=active]:text-zinc-900">
              <BrainIcon className="size-3" />
              Layer_2:Intent
            </TabsTrigger>
            <TabsTrigger value="atomic" className="text-[9px] px-0 uppercase font-bold tracking-widest h-full flex items-center gap-1.5 data-[state=active]:text-zinc-900">
              <ZapIcon className="size-3" />
              Layer_1:Atomic
            </TabsTrigger>
            <TabsTrigger value="physics" className="text-[9px] px-0 uppercase font-bold tracking-widest h-full flex items-center gap-1.5 data-[state=active]:text-zinc-900">
              <ActivityIcon className="size-3" />
              Layer_0:Physics
            </TabsTrigger>
          </TabsList>
          
          {isLoading && (
            <Badge variant="outline" className="text-[8px] h-4 px-1.5 animate-pulse border-zinc-200 text-zinc-400 font-normal">
              TRACING...
            </Badge>
          )}
        </div>

        {/* Tab Contents */}
        <div className="flex-1 overflow-auto relative">
          <TabsContent value="intent" className="m-0 h-full focus-visible:outline-none">
            <div className="p-4 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-zinc-300 uppercase font-bold">Semantic_Intent_Source</span>
                  <span className="text-[8px] text-zinc-300">GODAgent</span>
                </div>
                <div className="bg-zinc-50/50 rounded border border-zinc-100 p-3 overflow-auto max-h-[200px]">
                  <code className="text-[10px] text-zinc-500 whitespace-pre-wrap leading-relaxed block">
                    {intentTML || "[Awaiting_Intent_Sequence]"}
                  </code>
                </div>
              </div>
              
              <div className="rounded border border-zinc-100 bg-zinc-50/30 p-3 space-y-2">
                <div className="flex items-center gap-2 text-[9px] text-zinc-400 uppercase font-bold">
                  <InfoIcon className="size-3" />
                  Intent_Audit
                </div>
                <p className="text-[10px] text-zinc-400 leading-relaxed italic">
                  High-level semantic tags are emitted by the GODAgent. Coordinates and physical placement are abstract.
                </p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="atomic" className="m-0 h-full focus-visible:outline-none">
            <div className="p-4 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-zinc-300 uppercase font-bold">PA-TML_Physical_Atoms</span>
                  <span className="text-[8px] text-zinc-300">UIArchitect</span>
                </div>
                <div className="bg-zinc-50/50 rounded border border-zinc-100 p-3 overflow-auto max-h-[200px]">
                  <code className="text-[10px] text-zinc-500 whitespace-pre-wrap leading-relaxed block">
                    {atomicTML || "[Refinement_Pending]"}
                  </code>
                </div>
              </div>

              <Collapsible defaultOpen className="rounded border border-zinc-100 bg-white shadow-sm overflow-hidden">
                <CollapsibleTrigger className="w-full flex items-center justify-between p-3 bg-zinc-50/50 hover:bg-zinc-50 transition-colors">
                  <span className="text-[9px] text-zinc-400 uppercase font-bold">Molecular_Decomposition</span>
                  <ChevronDownIcon className="size-3 text-zinc-300" />
                </CollapsibleTrigger>
                <CollapsibleContent className="p-3 border-t border-zinc-100 bg-white">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-zinc-400">Box (Space)</span>
                      <span className="text-zinc-500 font-bold">{atomicTML?.match(/<Box/g)?.length || 0} units</span>
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-zinc-400">Text (Information)</span>
                      <span className="text-zinc-500 font-bold">{atomicTML?.match(/<Text/g)?.length || 0} units</span>
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-zinc-400">Slot (Causality)</span>
                      <span className="text-zinc-500 font-bold">{atomicTML?.match(/<Slot/g)?.length || 0} units</span>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </div>
          </TabsContent>

          <TabsContent value="physics" className="m-0 h-full focus-visible:outline-none">
            <div className="p-4 space-y-6">
              {/* Metabolism Panel */}
              <div className="space-y-4">
                <div className="text-[10px] text-zinc-300 uppercase tracking-widest font-bold border-b border-zinc-100 pb-1.5">
                  Metabolic_Diagnostics
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-[9px]">
                      <span className="text-zinc-400 uppercase">Visual_Heat</span>
                      <span className={cn(
                        "font-bold",
                        visualHeat > 20 ? "text-red-500" : "text-zinc-500"
                      )}>{visualHeat.toFixed(1)}°C</span>
                    </div>
                    <Progress value={Math.min(100, (visualHeat / 50) * 100)} className="h-1 bg-zinc-100" />
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between text-[9px]">
                      <span className="text-zinc-400 uppercase">Pixel_Density</span>
                      <span className="text-zinc-500 font-bold">{(pixelDensity * 100).toFixed(0)}%</span>
                    </div>
                    <Progress value={pixelDensity * 100} className="h-1 bg-zinc-100" />
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded border border-zinc-100 bg-zinc-50/50">
                  <div className="space-y-0.5">
                    <div className="text-[9px] text-zinc-300 uppercase font-bold tracking-tighter">Energy_Expenditure</div>
                    <div className="text-[14px] font-bold text-zinc-600">{energyCost.toFixed(2)} units</div>
                  </div>
                  <Badge variant="outline" className="text-[9px] border-zinc-200 text-zinc-400 bg-white">
                    -{optimizationRate}% KV_EFFICIENCY
                  </Badge>
                </div>
              </div>

              {/* Event Stream Placeholder */}
              <div className="space-y-3">
                <div className="text-[10px] text-zinc-300 uppercase tracking-widest font-bold border-b border-zinc-100 pb-1.5">
                  Causal_Event_Stream
                </div>
                <div className="text-[9px] font-mono text-zinc-300 italic py-4 text-center border border-dashed border-zinc-100 rounded">
                  [Awaiting_Physical_Interaction]
                </div>
              </div>
            </div>
          </TabsContent>
        </div>
        
        {/* Footer info */}
        <div className="h-6 px-4 border-t border-zinc-50 bg-zinc-50/10 flex items-center justify-between shrink-0">
          <span className="text-[8px] text-zinc-300 uppercase tracking-widest">Aios_Kernel_Refine_Engine</span>
          <span className="text-[8px] text-zinc-300">V1.0.2</span>
        </div>
      </Tabs>
    </div>
  );
}
