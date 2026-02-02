'use client';

import React, { useState, useCallback, useRef } from 'react';
import {
  MessageSquare,
  Layout as LayoutIcon,
  Code,
  Settings,
  ChevronRight,
  MousePointer2,
  Cpu,
  Activity,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { UIMessage } from 'ai';

// 模块组件
import { ContextModule } from './ContextModule';
import { LayoutModule } from './LayoutModule';

interface DevToolsProps {
  content: string;
  messages: UIMessage[];
  setMessages: (messages: UIMessage[]) => void;
  systemPrompt: string;
  setSystemPrompt: (prompt: string) => void;
  width: number;
  height: number;
  onRefresh: () => void;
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
  onRefresh,
  onSendMessage,
  isLoading,
  latency,
  showGrid,
  onToggleGrid,
  hoveredCell,
}: DevToolsProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [panelWidth, setPanelWidth] = useState(480);
  const [activeTab, setActiveTab] = useState('context');
  const isResizing = useRef(false);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isResizing.current) return;
    const newWidth = window.innerWidth - e.clientX;
    if (newWidth > 200 && newWidth < 1200) setPanelWidth(newWidth);
  }, []);

  const stopResizing = useCallback(() => {
    isResizing.current = false;
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', stopResizing);
  }, [handleMouseMove]);

  const startResizing = useCallback(() => {
    isResizing.current = true;
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', stopResizing);
  }, [handleMouseMove, stopResizing]);

  React.useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', stopResizing);
    };
  }, [handleMouseMove, stopResizing]);

  if (!isOpen) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setIsOpen(true)}
          className="p-2 bg-zinc-900 text-white border border-zinc-800 shadow-xl flex items-center gap-2 px-3 py-2"
        >
          <Activity className="w-3 h-3" />
          <span className="text-[10px] font-bold">内核调试</span>
        </button>
      </div>
    );
  }

  const tabTitles: Record<string, string> = {
    context: '对话流',
    layout: '预设库',
    payload: '缓存区',
    env: '内核配置',
  };

  return (
    <div
      className="fixed top-0 right-0 bottom-0 z-50 flex bg-white border-l border-zinc-200 font-sans text-zinc-900"
      style={{ width: `${panelWidth}px` }}
    >
      <div
        onMouseDown={startResizing}
        className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-zinc-900 transition-colors z-20"
      />

      {/* 侧边栏 */}
      <div className="w-12 bg-zinc-50 border-r border-zinc-200 flex flex-col items-center py-6 shrink-0 gap-6">
        <TabIcon
          active={activeTab === 'context'}
          onClick={() => setActiveTab('context')}
          icon={<MessageSquare className="w-4 h-4" />}
        />
        <TabIcon
          active={activeTab === 'layout'}
          onClick={() => setActiveTab('layout')}
          icon={<LayoutIcon className="w-4 h-4" />}
        />
        <TabIcon
          active={activeTab === 'payload'}
          onClick={() => setActiveTab('payload')}
          icon={<Code className="w-4 h-4" />}
        />
        <div className="mt-auto">
          <TabIcon
            active={activeTab === 'env'}
            onClick={() => setActiveTab('env')}
            icon={<Settings className="w-4 h-4" />}
          />
        </div>
      </div>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-9 flex items-center justify-between px-4 border-b border-zinc-100 shrink-0">
          <div className="flex items-center gap-4 text-[10px] font-bold text-zinc-400">
            <span className="text-zinc-900">{tabTitles[activeTab]}</span>
            {hoveredCell && (
              <div className="flex items-center gap-1.5 border-l border-zinc-100 pl-4">
                <MousePointer2 className="w-3 h-3" />
                <span className="text-zinc-900">
                  {hoveredCell.r}行:{hoveredCell.c}列
                </span>
                <span className="opacity-20">|</span>
                <span className="font-mono text-zinc-500">
                  "{hoveredCell.char}"
                </span>
              </div>
            )}
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="text-zinc-300 hover:text-zinc-900"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </header>

        <main className="flex-1 min-h-0 overflow-hidden">
          {activeTab === 'context' && (
            <ContextModule
              messages={messages}
              setMessages={setMessages}
              systemPrompt={systemPrompt}
              setSystemPrompt={setSystemPrompt}
              onSendMessage={onSendMessage}
              isLoading={isLoading}
            />
          )}
          {activeTab === 'layout' && (
            <ScrollArea className="h-full">
              <LayoutModule
                onApplyTemplate={(tpl) => onSendMessage(tpl, 'user')}
              />
            </ScrollArea>
          )}
          {activeTab === 'payload' && (
            <ScrollArea className="h-full bg-zinc-50 p-4 text-[11px] leading-relaxed whitespace-pre text-zinc-600 font-mono">
              {content || '[ 缓存为空 ]'}
            </ScrollArea>
          )}
          {activeTab === 'env' && (
            <div className="p-6 space-y-8 text-[11px] font-bold">
              <div className="space-y-4">
                <div className="flex items-center justify-between text-zinc-900 border-b border-zinc-50 pb-2">
                  <span>视觉辅助</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">网格叠加层</span>
                  <button
                    onClick={onToggleGrid}
                    className={cn(
                      'px-3 py-1 border transition-all text-[10px]',
                      showGrid
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-300 border-zinc-200'
                    )}
                  >
                    {showGrid ? '已开启' : '已关闭'}
                  </button>
                </div>
              </div>
              <div className="space-y-4">
                <div className="text-zinc-900 border-b border-zinc-50 pb-2">
                  内核规格
                </div>
                <div className="grid grid-cols-2 gap-px bg-zinc-100 border border-zinc-100 shadow-sm">
                  <div className="bg-white p-3">
                    <div className="text-zinc-300 text-[9px] mb-1">
                      物理分辨率
                    </div>
                    <div className="text-zinc-900">
                      {gridWidth}x{gridHeight}
                    </div>
                  </div>
                  <div className="bg-white p-3">
                    <div className="text-zinc-300 text-[9px] mb-1">
                      字符长宽比
                    </div>
                    <div className="text-zinc-900">1:2 物理像素</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        <footer className="h-7 border-t border-zinc-100 px-4 flex items-center justify-between text-[9px] font-bold text-zinc-400">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'w-2 h-2 rounded-full transition-colors',
                isLoading ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'
              )}
            />
            <span className="text-zinc-900">
              {isLoading ? '执行中' : '就绪'}
            </span>
            {latency && <span className="opacity-30">| 耗时: {latency}ms</span>}
          </div>
          <div className="flex items-center gap-4">
            <span>空间占用: {content.length} 字节</span>
            <Cpu className="w-3 h-3 text-zinc-200" />
          </div>
        </footer>
      </div>
    </div>
  );
});

function TabIcon({
  active,
  icon,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'p-2 transition-all relative',
        active ? 'text-zinc-900' : 'text-zinc-300 hover:text-zinc-500'
      )}
    >
      {icon}
      {active && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-4 bg-zinc-900" />
      )}
    </button>
  );
}
