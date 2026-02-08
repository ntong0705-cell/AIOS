'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { 
  Conversation, 
  ConversationContent, 
  ConversationScrollButton 
} from '@/components/ai-elements/conversation';
import { 
  Message, 
  MessageContent, 
  MessageResponse 
} from '@/components/ai-elements/message';
import { Terminal } from '@/components/ai-elements/terminal';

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

  /**
   * Fetch history for an existing session.
   */
  const fetchHistory = useCallback(async (sessionId: string) => {
    try {
      const response = await fetch(`/api/aios/chat?sessionId=${sessionId}`);
      if (response.ok) {
        const data: APIHistoryResponse = await response.json();
        const historyMessages: ChatMessage[] = data.history.map((msg, index: number) => ({
          id: `msg_hist_${index}_${Date.now()}`,
          role: msg.role === 'assistant' || msg.role === 'user' ? msg.role : 'assistant',
          content: msg.content,
          timestamp: msg.timestamp || Date.now()
        })).filter(msg => msg.role === 'user' || msg.role === 'assistant');
        
        setMessages(historyMessages);
        setSession({ id: sessionId, created: false });
        localStorage.setItem('aios_session_id', sessionId);
        
        if (data.lastSnapshot) {
          setCurrentTerminalOutput(data.lastSnapshot);
        } else {
          setCurrentTerminalOutput("SESSION LOADED\nREADY.");
        }
      }
    } catch (err) {
      console.error('Failed to load history:', err);
    }
  }, []);

  /**
   * Refresh the list of available sessions from the server.
   */
  const refreshSessions = useCallback(async (targetId?: string | null) => {
    try {
      const response = await fetch('/api/aios/chat');
      if (response.ok) {
        const data = await response.json();
        const sessions = data.sessions || [];
        setAvailableSessions(sessions);
        
        // If no target provided, use the latest one from server if we don't have one in state
        const idToLoad = targetId || localStorage.getItem('aios_session_id') || data.lastActiveSessionId;
        if (idToLoad && !session) {
          fetchHistory(idToLoad);
        }
      }
    } catch (err) {
      console.error('Failed to refresh sessions:', err);
    }
  }, [session, fetchHistory]);

  // Load available sessions and last session on mount
  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  /**
   * Create a completely new session.
   */
  const handleNewSession = () => {
    localStorage.removeItem('aios_session_id');
    setSession(null);
    setMessages([]);
    setCurrentTerminalOutput("NEW SESSION INITIALIZED\nWAITING FOR INPUT...");
  };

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
        localStorage.setItem('aios_session_id', newSessionId);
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

  return (
    <div className="flex flex-col h-screen bg-zinc-950 text-zinc-100 font-sans">
      {/* Top Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
          <div className="size-8 rounded bg-green-500 flex items-center justify-center">
            <span className="text-black font-bold text-xs">AIOS</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold">AIOS Terminal v1.0</h1>
              <select 
                value={session?.id || ''} 
                onChange={(e) => fetchHistory(e.target.value)}
                className="bg-zinc-800 border border-zinc-700 rounded text-[10px] px-2 py-0.5 outline-none focus:border-green-500 font-mono cursor-pointer hover:bg-zinc-700 transition-colors"
              >
                <option value="" disabled>SELECT_SESSION</option>
                {availableSessions.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.id.slice(0, 12)}... ({new Date(s.mtime).toLocaleTimeString()})
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[10px] text-zinc-500 font-mono">
              {session ? `ACTIVE: ${session.id}` : 'IDLE / NEW_SESSION'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isLoading && <span className="text-[10px] animate-pulse text-green-500">KERNEL_BUSY</span>}
          <button 
            onClick={handleNewSession}
            className="text-[10px] px-2 py-1 hover:bg-zinc-800 rounded border border-zinc-700 transition-colors"
          >
            NEW_SESSION
          </button>
          <button 
            onClick={() => { setMessages([]); setSession(null); setCurrentTerminalOutput(''); localStorage.removeItem('aios_session_id'); refreshSessions(); }}
            className="text-[10px] px-2 py-1 hover:bg-red-900/30 hover:text-red-400 rounded border border-zinc-700 transition-colors"
          >
            PURGE_VIEW
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex flex-1 overflow-hidden">
        {/* Left Panel: Terminal Visualization */}
        <div className="w-1/2 border-r border-zinc-800 p-6 flex flex-col gap-4 bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono text-zinc-400 uppercase tracking-widest">Physical Buffer (30x20)</h2>
          </div>
          <div className="flex-1 flex items-center justify-center bg-zinc-900/30 rounded-xl border border-zinc-800/50 shadow-inner overflow-hidden">
            <Terminal 
              output={currentTerminalOutput || "SYSTEM READY\nWAITING FOR INPUT..."} 
              isStreaming={isLoading}
              className="w-full h-full border-none rounded-none"
            />
          </div>
        </div>

        {/* Right Panel: Chat History (The Neural Trace) */}
        <div className="w-1/2 flex flex-col bg-zinc-900/10">
          <div className="px-6 py-4 border-b border-zinc-800/50 bg-zinc-900/20">
            <h2 className="text-xs font-mono text-zinc-400 uppercase tracking-widest">Neural Trace (History)</h2>
          </div>
          
          <Conversation className="flex-1">
            <ConversationContent>
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-zinc-600 gap-4 mt-20">
                  <div className="size-12 rounded-full border border-zinc-800 flex items-center justify-center">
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
          <div className="p-6 border-t border-zinc-800 bg-zinc-950">
            {error && (
              <div className="mb-4 text-xs text-red-400 bg-red-400/10 p-2 rounded border border-red-400/20 font-mono">
                CRITICAL_ERROR: {error}
              </div>
            )}
            <div className="relative group">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                disabled={isLoading}
                placeholder={isLoading ? "THINKING..." : "EXECUTE COMMAND..."}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg py-3 px-4 pl-10 text-sm focus:outline-none focus:border-green-500 focus:ring-1 focus:ring-green-500 transition-all placeholder:text-zinc-600 disabled:opacity-50"
              />
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 group-focus-within:text-green-500 transition-colors font-mono">
                {'>'}
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}