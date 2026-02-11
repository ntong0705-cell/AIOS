'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import useSWR from 'swr';
import { storage } from '@/lib/storage';

// ==========================================
// Types
// ==========================================

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface SessionInfo {
  id: string;
  created: boolean;
}

export interface AvailableSession {
  id: string;
  mtime: number;
}

export interface APIHistoryMessage {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  timestamp?: number;
}

export interface APIHistoryResponse {
  history: APIHistoryMessage[];
  ui?: any;
  lastSnapshot?: string;
}

// ==========================================
// Hook implementation
// ==========================================

export function useAIOSChat() {
  // State
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [availableSessions, setAvailableSessions] = useState<AvailableSession[]>([]);
  const [currentTerminalOutput, setCurrentTerminalOutput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isRawMode, setIsRawMode] = useState(false);
  const [isJsonMode, setIsJsonMode] = useState(false);
  const [loadedSessionId, setLoadedSessionId] = useState<string | null>(null);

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
    // CRITICAL: NEVER sync history while we are loading or streaming a response
    if (isLoading) return;

    // ONLY sync if the history data belongs to the session we are currently expecting
    if (historyData && historySessionId && historySessionId === session?.id && historySessionId !== loadedSessionId) {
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
      setLoadedSessionId(historySessionId);
      storage.set('aios_session_id', historySessionId);

      if (historyData.lastSnapshot) {
        setCurrentTerminalOutput(historyData.lastSnapshot);
      } else {
        // Fallback: render the last assistant message content as TML if possible
        const lastAssistantMessage = [...historyMessages].reverse().find(m => m.role === 'assistant');
        if (lastAssistantMessage && lastAssistantMessage.content.includes('<')) {
          import('@/services/tml/parser').then(({ StreamingTMLParser }) => {
            const parser = new StreamingTMLParser();
            parser.feed(lastAssistantMessage.content);
            parser.flush();
            setCurrentTerminalOutput(parser.getFrame());
          });
        } else {
          setCurrentTerminalOutput("SESSION LOADED\nREADY.");
        }
      }
    }
  }, [historyData, historySessionId, loadedSessionId, isLoading, session?.id]);

  // Handle history fetch errors
  useEffect(() => {
    if (historyError) {
      console.error('Failed to load history:', historyError);
      setError(`Failed to load session history: ${historyError.message}`);
    }
  }, [historyError]);

  /**
   * Fetch history for an existing session.
   */
  const handleSessionSelect = useCallback((sessionId: string) => {
    setHistorySessionId(sessionId);
    // When manually selecting a session, we update the session state immediately to trigger loading
    setSession({ id: sessionId, created: false });
  }, []);

  /**
   * Refresh the list of available sessions from the server.
   */
  const refreshSessions = useCallback(async (targetId?: string | null) => {
    const data = await mutateSessions();

    if (data) {
      const sessions = data.sessions || [];
      setAvailableSessions(sessions);

      const idToLoad = targetId || (messages.length === 0 ? (storage.get('aios_session_id') || data.lastActiveSessionId) : null);
      if (idToLoad && (idToLoad !== session?.id || messages.length === 0)) {
        setHistorySessionId(idToLoad);
      }
    }
  }, [messages.length, session?.id, mutateSessions]);

  // Load available sessions on mount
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
    setLoadedSessionId(null);
    setHistorySessionId(null);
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
      if (newSessionId) {
        if (!session || session.id !== newSessionId) {
          setSession({ id: newSessionId, created: !session });
          setLoadedSessionId(newSessionId);
          storage.set('aios_session_id', newSessionId);
        }
      }

      let accumulatedText = '';
      const decoder = new TextDecoder();
      let leftover = '';
      let activePrefix: 'T' | 'A' | null = null;
      
      while (true) {
        const { done, value } = await reader.read();
        const chunk = decoder.decode(value || new Uint8Array(), { stream: !done });
        const data = leftover + chunk;
        
        if (!data && done) break;

        const segments: string[] = [];
        let lastIdx = 0;
        
        // Scan for prefixes
        for (let i = 0; i < data.length - 1; i++) {
          if ((data[i] === 'T' || data[i] === 'A') && data[i+1] === ':') {
            if (i > lastIdx) {
              segments.push(data.slice(lastIdx, i));
            }
            lastIdx = i;
          }
        }

        // Buffer handling for partial prefixes at the very end
        let processableIdx = data.length;
        if (!done) {
          const lastChar = data[data.length - 1];
          if (lastChar === 'T' || lastChar === 'A') {
            processableIdx = data.length - 1;
          }
        }

        const remainingData = data.slice(lastIdx, processableIdx);
        leftover = data.slice(processableIdx);

        const allSegments = [...segments, remainingData].filter(Boolean);
        
        for (const segment of allSegments) {
          let content = segment;
          let prefix = activePrefix;

          if (segment.startsWith('T:')) {
            prefix = 'T';
            content = segment.slice(2);
            activePrefix = 'T';
          } else if (segment.startsWith('A:')) {
            prefix = 'A';
            content = segment.slice(2);
            activePrefix = 'A';
          } else if (!activePrefix) {
            // Default to text if no prefix has been seen yet
            prefix = 'T';
            activePrefix = 'T';
          }

          if (prefix === 'T') {
            accumulatedText += content;
            setMessages((prev) => {
              const existing = prev.find(m => m.id === 'streaming_id');
              if (existing) {
                return prev.map(m => m.id === 'streaming_id' ? { ...m, content: accumulatedText } : m);
              }
              return [...prev, { id: 'streaming_id', role: 'assistant', content: accumulatedText, timestamp: Date.now() }];
            });
          } else if (prefix === 'A') {
            // For ANSI, we usually want the full current frame
            setCurrentTerminalOutput(content);
          }
        }

        if (done) break;
      }

      clearTimeout(timeoutId);

      setMessages((prev) => {
        const existing = prev.find(m => m.id === 'streaming_id');
        if (existing) {
          // We only trim at the very end to avoid cutting off meaningful spaces during streaming
          const finalContent = accumulatedText.trim();
          return prev.map(m => m.id === 'streaming_id' ? { ...m, id: `msg_a_${Date.now()}`, content: finalContent } : m);
        }
        return prev;
      });

      mutateSessions();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  }, [inputValue, isLoading, session, mutateSessions]);

  return {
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
    
    // Actions
    setInputValue,
    setIsRawMode,
    setIsJsonMode,
    handleNewSession,
    handleSessionSelect,
    handleSubmit,
    refreshSessions,
  };
}
