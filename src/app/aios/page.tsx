'use client';

import React from 'react';
import { useAIOSChat } from '@/features/chat/hooks/use-aios-chat';
import { HeaderSection } from '@/features/chat/components/header-section';
import { TerminalSection } from '@/features/chat/components/terminal-section';
import { ChatSection } from '@/features/chat/components/chat-section';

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
    isRawMode,
    isJsonMode,
    historyLoading,
    rawStream,
    jsonFrame,
    contextPool,
    
    // Actions
    setInputValue,
    setIsRawMode,
    setIsJsonMode,
    handleNewSession,
    handleSessionSelect,
    handleSubmit,
  } = useAIOSChat();

  return (
    <div className="flex flex-col h-screen bg-white text-zinc-900 font-sans selection:bg-green-100 selection:text-green-900">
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
        {/* Left Panel: Terminal Visualization (Physical Buffer) */}
        <div className="w-[38%] h-full flex flex-col shrink-0">
          <TerminalSection 
            output={currentTerminalOutput}
            isLoading={isLoading}
          />
        </div>

        {/* Right Panel: Chat History (Neural Trace) */}
        <div className="w-[62%] h-full flex flex-col min-w-0">
          <ChatSection 
            messages={messages}
            isRawMode={isRawMode}
            isJsonMode={isJsonMode}
            rawStream={rawStream}
            jsonFrame={jsonFrame}
            contextPool={contextPool}
            onToggleRaw={setIsRawMode}
            onToggleJson={setIsJsonMode}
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
