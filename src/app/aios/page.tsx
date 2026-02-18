'use client';

import React from 'react';
import { useAIOSChat } from '@/features/chat/hooks/use-aios-chat';
import { HeaderSection } from '@/features/chat/components/header-section';
import { TerminalSection } from '@/features/chat/components/terminal-section';
import { ChatSection } from '@/features/chat/components/chat-section';
import { ACUIMonitor } from '@/components/ai-processing/acui-monitor';

/**
 * AIOS Page Component
 * Main entry point for the AIOS interface.
 * Uses useAIOSChat hook for state and business logic.
 */
export default function AIOSPage(): React.ReactElement {
  const {
    // State
    messages,
    inputValue,
    isLoading,
    session,
    availableSessions,
    currentTerminalOutput,
    error,
    viewMode,
    historyLoading,
    contextPool,
    currentMetrics,
    
    // Actions
    setInputValue,
    setViewMode,
    handleNewSession,
    handleSessionSelect,
    handleSubmit,
    handleTerminalClick,
  } = useAIOSChat();

  return (
    <div className="flex flex-col h-screen bg-white text-zinc-900 font-sans selection:bg-green-100 selection:text-green-900 overflow-hidden">
      {/* Top Header */}
      <HeaderSection 
        session={session}
        availableSessions={availableSessions}
        isLoading={isLoading}
        historyLoading={historyLoading}
        onNewSession={handleNewSession}
        onSessionSelect={handleSessionSelect}
      />

      {/* Main Workspace */}
      <main className="flex flex-1 overflow-hidden relative">
        {/* Left Panel: Terminal Visualization (Physical Buffer) & ACUI Monitor */}
        <div className="w-[38%] h-full flex flex-col shrink-0 border-r border-zinc-200">
          <div className="h-[60%] w-full overflow-hidden">
            <TerminalSection 
              output={currentTerminalOutput}
              isLoading={isLoading}
              onTerminalClick={handleTerminalClick}
            />
          </div>
          
          <div className="h-[40%] w-full overflow-hidden border-t border-zinc-100">
            <ACUIMonitor 
              intentTML={contextPool?.responseFrame?.ui}
              atomicTML={contextPool?.atomicTML}
              metrics={currentMetrics as any}
              isLoading={isLoading}
            />
          </div>
        </div>

        {/* Right Panel: Chat History (Neural Trace) */}
        <div className="w-[62%] h-full flex flex-col min-w-0">
          <ChatSection 
            messages={messages}
            viewMode={viewMode}
            contextPool={contextPool}
            onViewModeChange={setViewMode}
            inputValue={inputValue}
            onInputChange={setInputValue}
            onSend={handleSubmit}
            isLoading={isLoading}
            error={error}
          />
        </div>
        
        {/* Decorative elements */}
        <div className="absolute bottom-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-zinc-200 to-transparent pointer-events-none" />
      </main>
    </div>
  );
}
