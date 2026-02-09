'use client';

import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import useSWR from 'swr';
import dynamic from 'next/dynamic';
import { storage } from '@/lib/storage';

// Dynamic imports for code splitting
const Terminal = dynamic(
  () => import('@/components/ai-elements/terminal').then(mod => mod.Terminal),
  {
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-zinc-100/50">
        <div className="text-xs text-zinc-400 font-mono">INITIALIZING TERMINAL...</div>
      </div>
    )
  }
);

const Conversation = dynamic(
  () => import('@/components/ai-elements/conversation').then(mod => mod.Conversation),
  { ssr: false }
);

const ConversationContent = dynamic(
  () => import('@/components/ai-elements/conversation').then(mod => mod.ConversationContent),
  { ssr: false }
);

const ConversationScrollButton = dynamic(
  () => import('@/components/ai-elements/conversation').then(mod => mod.ConversationScrollButton),
  { ssr: false }
);

const Message = dynamic(
  () => import('@/components/ai-elements/message').then(mod => mod.Message),
  { ssr: false }
);

const MessageContent = dynamic(
  () => import('@/components/ai-elements/message').then(mod => mod.MessageContent),
  { ssr: false }
);

const MessageResponse = dynamic(
  () => import('@/components/ai-elements/message').then(mod => mod.MessageResponse),
  { ssr: false }
);

// ==========================================
// Types
// ==========================================

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

interface SessionInfo {
  id: string;
  created: boolean;
}

interface AvailableSession {
  id: string;
  mtime: number;
}

interface APIHistoryMessage {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  timestamp?: number;
}

interface APIHistoryResponse {
  history: APIHistoryMessage[];
  ui?: any;
  lastSnapshot?: string;
}

// ==========================================
// Main Page Component
// ==========================================

export default function AIOSPage(): React.ReactElement {
  // State
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [availableSessions, setAvailableSessions] = useState<AvailableSession[]>([]);
  const [currentTerminalOutput, setCurrentTerminalOutput] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Refs
  const abortControllerRef = useRef<AbortController | null>(null);

  // SWR fetcher
  const fetcher = useCallback(async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response.json();
  }, []);

  // SWR: Fetch available sessions
  const { data: sessionsData, mutate: mutateSessions } = useSWR(
    '/api/aios/chat',
    fetcher,
    {
      revalidateOnFocus: false,
      errorRetryCount: 3,
      dedupingInterval: 5000,
    }
  );

  // Update available sessions when SWR data changes
  useEffect(() => {
    if (sessionsData?.sessions) {
      setAvailableSessions(sessionsData.sessions);
    }
  }, [sessionsData]);

  // SWR: Fetch history for selected session
  const [historySessionId, setHistorySessionId] = useState<string | null>(null);

  const { data: historyData, error: historyError, isLoading: historyLoading } = useSWR(
    historySessionId ? `/api/aios/chat?sessionId=${historySessionId}` : null,
    fetcher,
    {
      revalidateOnFocus: false,
      errorRetryCount: 3,
      dedupingInterval: 5000,
    }
  );

  // Process history data when it changes
  useEffect(() => {
    if (historyData && historySessionId) {
      const now = Date.now();
      const historyMessages: ChatMessage[] = historyData.history
        .filter((msg: APIHistoryMessage) => msg.role === 'user' || msg.role === 'assistant')
        .map((msg: APIHistoryMessage, index: number) => ({
          id: `msg_hist_${index}_${now}`,
          role: msg.role === 'assistant' || msg.role === 'user' ? msg.role : 'assistant',
          content: msg.content,
          timestamp: msg.timestamp || now
        }));

      setMessages(historyMessages);
      setSession({ id: historySessionId, created: false });
      storage.set('aios_session_id', historySessionId);

      if (historyData.lastSnapshot) {
        setCurrentTerminalOutput(historyData.lastSnapshot);
      } else {
        setCurrentTerminalOutput("SESSION LOADED\nREADY.");
      }
    }
  }, [historyData, historySessionId]);

  // Handle history fetch errors
  useEffect(() => {
    if (historyError) {
      console.error('Failed to load history:', historyError);
    }
  }, [historyError]);

  /**
   * Fetch history for an existing session.
   */
  const fetchHistory = useCallback((sessionId: string) => {
    setHistorySessionId(sessionId);
  }, []);

  /**
   * Refresh the list of available sessions from the server.
   */
  const refreshSessions = useCallback(async (targetId?: string | null) => {
    // Trigger SWR revalidation
    const data = await mutateSessions();

    if (data) {
      const sessions = data.sessions || [];
      setAvailableSessions(sessions);

      // If no target provided, use the latest one from server if we don't have one in state
      const idToLoad = targetId || storage.get('aios_session_id') || data.lastActiveSessionId;
      if (idToLoad && !session) {
        fetchHistory(idToLoad);
      }
    }
  }, [session, fetchHistory, mutateSessions]);

  // Load available sessions and last session on mount
  useEffect(() => {
    refreshSessions();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Create a completely new session.
   */
  const handleNewSession = useCallback(() => {
    storage.remove('aios_session_id');
    setSession(null);
    setMessages([]);
    setCurrentTerminalOutput("NEW SESSION INITIALIZED\nWAITING FOR INPUT...");
  }, []);

  /**
   * Handle form submission.
   */
  const handleSubmit = useCallback(async () => {
    const message = inputValue.trim();
    if (!message || isLoading) return;

    setError(null);

    const userMessage: ChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    const TIMEOUT_MS = 45000;

    try {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      const timeoutId = setTimeout(() => {
        abortControllerRef.current?.abort();
      }, TIMEOUT_MS);

      const response = await fetch('/api/aios/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session?.id,
          message,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const newSessionId = response.headers.get('X-Session-ID');
      if (newSessionId && (!session || session.id !== newSessionId)) {
        setSession({ id: newSessionId, created: !session });
        storage.set('aios_session_id', newSessionId);
        refreshSessions(newSessionId);
      }

      let accumulatedText = '';
      const decoder = new TextDecoder();
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value, { stream: true });
        const segments = chunk.split(/(?=[TA]:)/);
        
        for (const segment of segments) {
          if (segment.startsWith('T:')) {
            const text = segment.slice(2);
            accumulatedText += text;
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'assistant' && last.id === 'streaming_id') {
                return [...prev.slice(0, -1), { ...last, content: accumulatedText }];
              }
              return [...prev, { id: 'streaming_id', role: 'assistant', content: accumulatedText, timestamp: Date.now() }];
            });
          } else if (segment.startsWith('A:')) {
            const ansi = segment.slice(2);
            setCurrentTerminalOutput(ansi);
          }
        }
      }

      clearTimeout(timeoutId);

      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.role === 'assistant' && last.id === 'streaming_id') {
          return [...prev.slice(0, -1), { ...last, id: `msg_a_${Date.now()}` }];
        }
        return prev;
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  }, [inputValue, isLoading, session, refreshSessions]);

  // Optimized event handlers with useCallback
  const handleSessionSelect = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    fetchHistory(e.target.value);
  }, [fetchHistory]);

  const handlePurgeView = useCallback(() => {
    setMessages([]);
    setSession(null);
    setCurrentTerminalOutput('');
    storage.remove('aios_session_id');
    refreshSessions();
  }, [refreshSessions]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSubmit();
    }
  }, [handleSubmit]);

  return (
    <div className="flex flex-col h-screen bg-zinc-50 text-zinc-900 font-sans">
      {/* Top Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 bg-white/50 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
          <div className="size-8 rounded bg-green-500 flex items-center justify-center">
            <span className="text-black font-bold text-xs">AIOS</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold">AIOS Terminal v1.0</h1>
              <select
                value={session?.id || ''}
                onChange={handleSessionSelect}
                disabled={historyLoading}
                className="bg-white border border-zinc-300 rounded text-[10px] px-2 py-0.5 outline-none focus:border-green-500 font-mono cursor-pointer hover:bg-zinc-50 transition-colors disabled:opacity-50">
                <option value="" disabled>SELECT_SESSION</option>
                {availableSessions.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.id.slice(0, 12)}... ({new Date(s.mtime).toLocaleTimeString()})
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[10px] text-zinc-400 font-mono">
              {session ? `ACTIVE: ${session.id}` : 'IDLE / NEW_SESSION'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isLoading && <span className="text-[10px] animate-pulse text-green-500">KERNEL_BUSY</span>}
          <button
            onClick={handleNewSession}
            className="text-[10px] px-2 py-1 hover:bg-zinc-100 rounded border border-zinc-300 transition-colors"
          >
            NEW_SESSION
          </button>
          <button
            onClick={handlePurgeView}
            className="text-[10px] px-2 py-1 hover:bg-red-50 hover:text-red-600 rounded border border-zinc-300 transition-colors"
          >
            PURGE_VIEW
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex flex-1 overflow-hidden">
        {/* Left Panel: Terminal Visualization */}
        <div className="w-1/2 border-r border-zinc-200 p-6 flex flex-col gap-4 bg-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono text-zinc-400 uppercase tracking-widest">Physical Buffer (30x20)</h2>
          </div>
          <div className="flex-1 flex items-center justify-center bg-zinc-100/50 rounded-xl border border-zinc-200/50 shadow-inner overflow-hidden">
            <Terminal 
              output={currentTerminalOutput || "SYSTEM READY\nWAITING FOR INPUT..."} 
              isStreaming={isLoading}
              className="w-full h-full border-none rounded-none"
            />
          </div>
        </div>

        {/* Right Panel: Chat History (The Neural Trace) */}
        <div className="w-1/2 flex flex-col bg-white/50">
          <div className="px-6 py-4 border-b border-zinc-200/50 bg-white/50">
            <h2 className="text-xs font-mono text-zinc-400 uppercase tracking-widest">Neural Trace (History)</h2>
          </div>
          
          <Conversation className="flex-1">
            <ConversationContent>
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-zinc-400 gap-4 mt-20">
                  <div className="size-12 rounded-full border border-zinc-300 flex items-center justify-center">
                    <span className="text-2xl">⚡</span>
                  </div>
                  <p className="text-sm">Initiate command sequence to begin.</p>
                </div>
              )}
              
              {messages.map((msg) => (
                <Message key={msg.id} from={msg.role}>
                  <MessageContent>
                    <MessageResponse>
                      {msg.content}
                    </MessageResponse>
                  </MessageContent>
                </Message>
              ))}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>

          {/* Input Area */}
          <div className="p-6 border-t border-zinc-200 bg-white">
            {error && (
              <div className="mb-4 text-xs text-red-600 bg-red-50 p-2 rounded border border-red-200 font-mono">
                CRITICAL_ERROR: {error}
              </div>
            )}
            <div className="relative group">
              <input
                type="text"
                value={inputValue}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
                placeholder={isLoading ? "THINKING..." : "EXECUTE COMMAND..."}
                className="w-full bg-white border border-zinc-300 rounded-lg py-3 px-4 pl-10 text-sm focus:outline-none focus:border-green-500 focus:ring-1 focus:ring-green-500 transition-all placeholder:text-zinc-400 disabled:opacity-50"
              />
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-green-500 transition-colors font-mono">
                {'>'}
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}