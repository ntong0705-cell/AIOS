'use client';

import React from 'react';
import { SessionInfo, AvailableSession } from '../hooks/use-aios-chat';

interface HeaderSectionProps {
  session: SessionInfo | null;
  availableSessions: AvailableSession[];
  isLoading: boolean;
  historyLoading: boolean;
  onNewSession: () => void;
  onSessionSelect: (sessionId: string) => void;
}

export function HeaderSection({
  session,
  availableSessions,
  isLoading,
  historyLoading,
  onNewSession,
  onSessionSelect
}: HeaderSectionProps) {
  return (
    <header className="flex items-center justify-between px-6 py-2 border-b border-zinc-100 bg-white z-10 shrink-0">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold tracking-tighter text-zinc-900">AIOS_UNIT_01</span>
          <span className="text-[10px] text-zinc-300 font-mono">/</span>
          <select
            value={session?.id || ''}
            onChange={(e) => onSessionSelect(e.target.value)}
            disabled={historyLoading}
            className="bg-transparent text-[10px] font-mono text-zinc-400 outline-none cursor-pointer hover:text-zinc-900 transition-colors disabled:opacity-50">
            <option value="" disabled>ROOT_SESSION</option>
            {availableSessions.map(s => (
              <option key={s.id} value={s.id}>
                {s.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </div>
      </div>
      
      <div className="flex items-center gap-4">
        {isLoading && (
          <span className="text-[10px] font-mono text-green-600 animate-pulse tracking-tight">EXEC_BUSY</span>
        )}
        <button
          onClick={onNewSession}
          className="text-[10px] font-mono text-zinc-400 hover:text-zinc-900 transition-colors uppercase tracking-tight"
        >
          [ Reset_Buffer ]
        </button>
      </div>
    </header>
  );
}
