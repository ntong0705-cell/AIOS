'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { UserAction, ScreenDefinition } from '@/aios/protocol/schema';

// shadcn/ui components
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';

// ai-elements components
import {
  Reasoning,
  ReasoningTrigger,
  ReasoningContent,
} from '@/components/ai-elements/reasoning';

// Local components
import { PowerShellTerminal, POWERSHELL_COLORS } from './components/PowerShellTerminal';
import { SystemStatus } from './components/SystemStatus';
import { LogEntry } from './components/LogEntry';

// Icons
import {
  TerminalIcon,
  CpuIcon,
  ActivityIcon,
  HardDriveIcon,
} from 'lucide-react';

// Types for our API response
interface AIOSResponse {
  snapshot: string;
  screenData: ScreenDefinition;
  screenId: string;
  history: any[];
  meta?: {
    focusId?: string;
    message?: string;
  };
}

export default function AIOSPage() {
  // Client State
  const [snapshot, setSnapshot] = useState<string>('Booting AIOS Web Bridge...');
  const [screenData, setScreenData] = useState<ScreenDefinition | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [currentScreenId, setCurrentScreenId] = useState<string>('home_menu');
  const [isLoading, setIsLoading] = useState(false);
  const [logs, setLogs] = useState<{ time: string; msg: string }[]>([]);
  const [inputCmd, setInputCmd] = useState('');

  // Initial Load
  useEffect(() => {
    handleAction(null);
  }, []);

  // API Call Handler
  const handleAction = async (action: UserAction | null) => {
    setIsLoading(true);
    try {
      if (action) {
        addLog(`Action: ${action.type} -> ${action.componentId}`);
      } else {
        addLog('System: Boot Sequence');
      }

      const res = await fetch('/api/aios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          history,
          currentScreenId,
          screenData,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `API Error: ${res.statusText}`);
      }

      const data: AIOSResponse = await res.json();

      setSnapshot(data.snapshot);
      setScreenData(data.screenData);
      setHistory(data.history);
      setCurrentScreenId(data.screenId);

      if (data.meta?.message) {
        addLog(`🧠 CoT: ${data.meta.message}`);
      }
    } catch (err: any) {
      addLog(`Error: ${err.message}`);
      setSnapshot(`
   SYSTEM ERROR: ${err.message}
   Please refresh.`);
    } finally {
      setIsLoading(false);
    }
  };

  const addLog = (msg: string) => {
    setLogs((prev) => [
      { time: new Date().toLocaleTimeString(), msg },
      ...prev.slice(0, 99),
    ]);
  };

  // Keyboard Handlers
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isLoading) return;

    let action: UserAction | null = null;

    switch (e.key) {
      case 'ArrowUp':
        action = { type: 'navigation', componentId: 'unknown', value: 'up' };
        break;
      case 'ArrowDown':
        action = { type: 'navigation', componentId: 'unknown', value: 'down' };
        break;
      case 'Enter':
        const focusId = screenData?.meta?.focusId || 'unknown';
        action = { type: 'submit', componentId: focusId, value: 'enter' };
        break;
    }

    if (action) {
      e.preventDefault();
      handleAction(action);
    }
  };

  // Command Input Handler
  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCmd.trim()) return;

    const focusId = screenData?.meta?.focusId || 'cmd_line';
    handleAction({
      type: 'submit',
      componentId: focusId,
      value: inputCmd,
    });
    setInputCmd('');
  };

  // Clear terminal
  const handleClear = () => {
    setSnapshot('');
    addLog('System: Terminal cleared');
  };

  // Copy terminal content
  const handleCopy = () => {
    navigator.clipboard.writeText(snapshot);
    addLog('System: Content copied to clipboard');
  };

  return (
    <div
      className="flex min-h-screen gap-0 overflow-hidden bg-background font-mono"
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      {/* LEFT: System Panel */}
      <div className="flex w-80 flex-col gap-0 border-r border-border bg-card">
        {/* Header */}
        <Card className="rounded-none border-0 border-b border-border shadow-none">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TerminalIcon className="size-5" style={{ color: POWERSHELL_COLORS.accent }} />
                <CardTitle className="text-sm font-bold tracking-wider">
                  AIOS v1.0
                </CardTitle>
              </div>
              <SystemStatus isLoading={isLoading} />
            </div>
            <CardDescription className="text-xs">
              AI Operating System PowerShell
            </CardDescription>
          </CardHeader>
        </Card>

        {/* System Stats */}
        <div className="grid grid-cols-2 gap-0 border-b border-border">
          <div className="flex items-center gap-2 border-r border-border p-3">
            <CpuIcon className="size-4 text-muted-foreground" />
            <div>
              <div className="text-[10px] uppercase text-muted-foreground">Screen</div>
              <div className="text-xs font-semibold">{currentScreenId}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 p-3">
            <ActivityIcon className="size-4 text-muted-foreground" />
            <div>
              <div className="text-[10px] uppercase text-muted-foreground">History</div>
              <div className="text-xs font-semibold">{history.length} msgs</div>
            </div>
          </div>
        </div>

        {/* Command Input - PowerShell Style */}
        <div className="border-b border-border p-3">
          <form onSubmit={handleCommandSubmit}>
            <div className="flex items-center gap-1">
              <span
                className="text-sm font-bold"
                style={{ color: POWERSHELL_COLORS.accent }}
              >
                PS{'>'}
              </span>
              <input
                type="text"
                className="h-8 flex-1 bg-transparent px-2 font-mono text-sm outline-none"
                style={{ color: POWERSHELL_COLORS.fg }}
                placeholder="Enter command..."
                value={inputCmd}
                onChange={(e) => setInputCmd(e.target.value)}
                disabled={isLoading}
              />
            </div>
          </form>
        </div>

        {/* System Logs */}
        <div className="flex flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-border bg-muted/30 px-3 py-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              System Logs
            </span>
            <Badge variant="outline" className="h-4 text-[10px]">
              {logs.length}
            </Badge>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2">
              {logs.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  No logs yet...
                </div>
              ) : (
                logs.map((log, i) => (
                  <LogEntry key={i} timestamp={log.time} message={log.msg} />
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </div>

      {/* CENTER: PowerShell Terminal Display */}
      <div className="relative flex flex-1 flex-col items-center justify-center p-8"
        style={{ backgroundColor: '#0a0a0a' }}
      >
        {/* PowerShell Terminal */}
        <PowerShellTerminal
          content={snapshot}
          width={30}
          height={20}
          isLoading={isLoading}
          onClear={handleClear}
          onCopy={handleCopy}
        />
      </div>

      {/* RIGHT: State Inspector */}
      <div className="flex w-80 flex-col border-l border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border bg-muted/30 px-4 py-3">
          <HardDriveIcon className="size-4 text-muted-foreground" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            State Inspector
          </span>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4">
            {/* Current Screen Info */}
            <div className="mb-4">
              <div className="mb-2 text-[10px] uppercase text-muted-foreground">
                Current Screen
              </div>
              <Badge
                variant="secondary"
                className="font-mono text-xs"
                style={{ backgroundColor: POWERSHELL_COLORS.bg, color: POWERSHELL_COLORS.fg }}
              >
                {currentScreenId}
              </Badge>
            </div>

            <Separator className="my-4" />

            {/* Focus Info */}
            {screenData?.meta?.focusId && (
              <div className="mb-4">
                <div className="mb-2 text-[10px] uppercase text-muted-foreground">
                  Focus ID
                </div>
                <code className="rounded bg-muted px-2 py-1 text-xs">
                  {screenData.meta.focusId}
                </code>
              </div>
            )}

            <Separator className="my-4" />

            {/* CoT / Reasoning */}
            {screenData?.meta?.message && (
              <div className="mb-4">
                <div className="mb-2 text-[10px] uppercase text-muted-foreground">
                  Chain of Thought
                </div>
                <Reasoning defaultOpen={false}>
                  <ReasoningTrigger />
                  <ReasoningContent>{screenData.meta.message}</ReasoningContent>
                </Reasoning>
              </div>
            )}

            <Separator className="my-4" />

            {/* Raw State Data */}
            <div className="mb-2 text-[10px] uppercase text-muted-foreground">
              Raw State
            </div>
            <pre className="overflow-auto rounded bg-muted p-3 text-[10px] leading-relaxed">
              {JSON.stringify(screenData, null, 2)}
            </pre>
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
