'use client';

import React, { useState } from 'react';
import { Activity } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { UIMessage } from 'ai';
import { DEVTOOLS_TABS, DEVTOOLS_STRINGS } from '../constants';

// 模块组件
import { ContextModule } from '../ContextModule/index';
import { LayoutModule } from '../LayoutModule';

// 子组件
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { Footer } from './Footer';
import { EnvTab } from './EnvTab';
import { useResizer } from './useResizer';

interface DevToolsProps {
  content: string;
  messages: UIMessage[];
  setMessages: (messages: UIMessage[]) => void;
  systemPrompt: string;
  setSystemPrompt: (prompt: string) => void;
  width: number;
  height: number;
  onSendMessage: (text: string, role?: string) => void;
  isLoading: boolean;
  latency?: number;
  showGrid: boolean;
  onToggleGrid: () => void;
  hoveredCell: { char: string; r: number; c: number; span: number } | null;
}

export const DevTools = React.memo(function DevTools({
  content,
  messages,
  setMessages,
  systemPrompt,
  setSystemPrompt,
  width: gridWidth,
  height: gridHeight,
  onSendMessage,
  isLoading,
  latency,
  showGrid,
  onToggleGrid,
  hoveredCell,
}: DevToolsProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<string>(DEVTOOLS_TABS.CONTEXT);
  const { panelWidth, startResizing } = useResizer(480);

  if (!isOpen) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setIsOpen(true)}
          className="p-2 bg-zinc-900 text-white border border-zinc-800 shadow-xl flex items-center gap-2 px-3 py-2"
        >
          <Activity className="w-3 h-3" />
          <span className="text-[10px] font-bold">
            {DEVTOOLS_STRINGS.TRIGGER_LABEL}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed top-0 right-0 bottom-0 z-50 flex bg-white border-l border-zinc-200 font-sans text-zinc-900"
      style={{ width: `${panelWidth}px` }}
    >
      <div
        onMouseDown={startResizing}
        className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-zinc-900 transition-colors z-20"
      />

      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeTab={activeTab}
          hoveredCell={hoveredCell}
          onClose={() => setIsOpen(false)}
        />

        <main className="flex-1 min-h-0 overflow-hidden">
          {activeTab === DEVTOOLS_TABS.CONTEXT && (
            <ContextModule
              messages={messages}
              setMessages={setMessages}
              systemPrompt={systemPrompt}
              setSystemPrompt={setSystemPrompt}
              onSendMessage={onSendMessage}
              isLoading={isLoading}
            />
          )}
          {activeTab === DEVTOOLS_TABS.LAYOUT && (
            <ScrollArea className="h-full">
              <LayoutModule
                onApplyTemplate={(tpl) => onSendMessage(tpl, 'user')}
              />
            </ScrollArea>
          )}
          {activeTab === DEVTOOLS_TABS.PAYLOAD && (
            <ScrollArea className="h-full bg-zinc-50 p-4 text-[11px] leading-relaxed whitespace-pre text-zinc-600 font-mono">
              {content || DEVTOOLS_STRINGS.PLACEHOLDERS.EMPTY_CACHE}
            </ScrollArea>
          )}
          {activeTab === DEVTOOLS_TABS.ENV && (
            <EnvTab
              showGrid={showGrid}
              onToggleGrid={onToggleGrid}
              gridWidth={gridWidth}
              gridHeight={gridHeight}
            />
          )}
        </main>

        <Footer
          isLoading={isLoading}
          latency={latency}
          contentLength={content.length}
        />
      </div>
    </div>
  );
});
