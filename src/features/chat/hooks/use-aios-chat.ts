'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import useSWR from 'swr';
import { storage } from '@/lib/storage';
import { parse } from 'partial-json-parser';

// ==========================================
// Types
// ==========================================

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  reasoning?: string;
  metadata?: any;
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
  parsedHistory?: Array<APIHistoryMessage & { parsedFrame?: { thought?: string; chat?: string; ui?: string } }>;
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
  const [currentMetrics, setCurrentMetrics] = useState<any>(null);
  const [historySessionId, setHistorySessionId] = useState<string | null>(null);
  const [rawStream, setRawStream] = useState<string>('');

  // Refs
  const abortControllerRef = useRef<AbortController | null>(null);

  // ==========================================
  // Callbacks
  // ==========================================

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
      revalidateOnReconnect: false,
      errorRetryCount: 3,
      dedupingInterval: 5000,
    }
  );

  const { data: historyData, error: historyError, isLoading: historyLoading } = useSWR(
    (historySessionId && historySessionId !== 'null' && historySessionId !== 'undefined') 
      ? `/api/aios/chat?sessionId=${encodeURIComponent(historySessionId)}` 
      : null,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      errorRetryCount: 1,
      dedupingInterval: 10000,
    }
  );

  const handleSessionSelect = useCallback((sessionId: string) => {
    setHistorySessionId(sessionId);
    setSession({ id: sessionId, created: false });
  }, []);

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

  const handleNewSession = useCallback(() => {
    storage.remove('aios_session_id');
    setSession(null);
    setMessages([]);
    setLoadedSessionId(null);
    setHistorySessionId(null);
    setCurrentTerminalOutput("NEW SESSION INITIALIZED\nWAITING FOR INPUT...");
  }, []);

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
    setRawStream('');

    const TIMEOUT_MS = 45000;

    try {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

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
      const activeSessionId = newSessionId || session?.id || null;
      if (newSessionId) {
        if (!session || session.id !== newSessionId) {
          setSession({ id: newSessionId, created: !session });
          setLoadedSessionId(newSessionId);
          storage.set('aios_session_id', newSessionId);
        }
      }

      let accumulatedRaw = '';
      const decoder = new TextDecoder();
      let sawUI = false;
      let sawChat = false;
      
      while (true) {
        const { done, value } = await reader.read();
        const chunk = decoder.decode(value || new Uint8Array(), { stream: !done });
        if (chunk) {
          setRawStream((prev) => prev + chunk);
        }
        
        let processableChunk = chunk;
        if (chunk.includes('[METADATA]')) {
          const parts = chunk.split('[METADATA]');
          processableChunk = parts[0];
          const metaPart = parts[1].replace('[/METADATA]', '').trim();
          try {
            const metadata = JSON.parse(metaPart);
            setCurrentMetrics(metadata);
          } catch (e) {}
        }

        if (chunk.includes('[PARSED_HISTORY]')) {
          const parts = chunk.split('[PARSED_HISTORY]');
          processableChunk = parts[0];
          const historyPart = parts[1].replace('[/PARSED_HISTORY]', '').trim();
          try {
            const parsed = JSON.parse(historyPart) as Array<APIHistoryMessage & { parsedFrame?: { thought?: string; chat?: string; ui?: string } }>;
            const mapped = parsed
              .filter((msg) => msg.role === 'user' || msg.role === 'assistant')
              .map((msg, index) => ({
                id: `msg_hist_${index}_${Date.now()}`,
                role: msg.role === 'assistant' || msg.role === 'user' ? msg.role : 'assistant',
                content: msg.parsedFrame?.chat ?? msg.content,
                reasoning: msg.parsedFrame?.thought,
                timestamp: msg.timestamp || Date.now(),
              }));
            setMessages(mapped);

            const lastAssistant = [...parsed].reverse().find((m) => m.role === 'assistant' && m.parsedFrame?.ui);
            if (lastAssistant?.parsedFrame?.ui) {
              import('@/services/tml/parser').then(({ StreamingTMLParser }) => {
                const parser = new StreamingTMLParser();
                parser.feed(lastAssistant.parsedFrame!.ui!);
                parser.flush();
                setCurrentTerminalOutput(parser.getFrame());
              });
            }
          } catch (e) {}
        }
        
        accumulatedRaw += processableChunk;

        try {
          const frame = parse(accumulatedRaw);
          if (frame.ui) {
            import('@/services/tml/parser').then(({ StreamingTMLParser }) => {
              const parser = new StreamingTMLParser();
              parser.feed(frame.ui);
              parser.flush();
              setCurrentTerminalOutput(parser.getFrame());
            });
            sawUI = true;
          }

          setMessages((prev) => {
            const existing = prev.find(m => m.id === 'streaming_id');
            const updatedMsg = {
              id: 'streaming_id',
              role: 'assistant' as const,
              content: frame.chat || '',
              reasoning: frame.thought || undefined,
              metadata: currentMetrics || existing?.metadata,
              timestamp: existing?.timestamp || Date.now()
            };

            if (existing) {
              return prev.map(m => m.id === 'streaming_id' ? updatedMsg : m);
            }
            return [...prev, updatedMsg];
          });
          if (frame.chat) {
            sawChat = true;
          }
        } catch (e) {}

        if (done) break;
      }

      let finalChat: string | null = null;
      if (!sawChat) {
        try {
          const finalFrame = JSON.parse(accumulatedRaw);
          if (finalFrame && typeof finalFrame.chat === 'string') {
            finalChat = finalFrame.chat;
          }
        } catch {
          try {
            const finalFrame = parse(accumulatedRaw);
            if (finalFrame && typeof finalFrame.chat === 'string') {
              finalChat = finalFrame.chat;
            }
          } catch {}
        }
      }

      setMessages((prev) => {
        const existing = prev.find(m => m.id === 'streaming_id');
        if (existing) {
          const content = existing.content || finalChat || existing.content;
          return prev.map(m => m.id === 'streaming_id' ? { ...m, id: `msg_a_${Date.now()}`, content } : m);
        }
        if (finalChat && finalChat.trim()) {
          return [
            ...prev,
            {
              id: `msg_a_${Date.now()}`,
              role: 'assistant' as const,
              content: finalChat,
              timestamp: Date.now()
            }
          ];
        }
        return prev;
      });

      if (!sawUI && activeSessionId) {
        fetch(`/api/aios/chat?sessionId=${encodeURIComponent(activeSessionId)}`)
          .then(res => res.ok ? res.json() : null)
          .then((data: APIHistoryResponse | null) => {
            if (data?.lastSnapshot) {
              setCurrentTerminalOutput(data.lastSnapshot);
            }
          })
          .catch(() => {});
      }

      mutateSessions();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  }, [inputValue, isLoading, session, mutateSessions, currentMetrics]);

  // ==========================================
  // Effects
  // ==========================================

  useEffect(() => {
    if (sessionsData?.sessions) {
      setAvailableSessions(sessionsData.sessions);
    }
  }, [sessionsData]);

  useEffect(() => {
    if (isLoading) return;

      if (historyData && historySessionId && historySessionId === session?.id && historySessionId !== loadedSessionId) {
        const now = Date.now();
        const sourceHistory = (isJsonMode && historyData.parsedHistory?.length)
          ? historyData.parsedHistory
          : historyData.history;
        const historyMessages: ChatMessage[] = sourceHistory
          .filter((msg: APIHistoryMessage) => msg.role === 'user' || msg.role === 'assistant')
          .map((msg: APIHistoryMessage & { parsedFrame?: { thought?: string; chat?: string; ui?: string } }, index: number) => ({
            id: `msg_hist_${index}_${now}`,
            role: msg.role === 'assistant' || msg.role === 'user' ? msg.role : 'assistant',
            content: msg.parsedFrame?.chat ?? msg.content,
            reasoning: msg.parsedFrame?.thought,
            timestamp: msg.timestamp || now
          }));

      setMessages(historyMessages);
      setSession({ id: historySessionId, created: false });
      setLoadedSessionId(historySessionId);
      storage.set('aios_session_id', historySessionId);

      if (historyData.lastSnapshot) {
        setCurrentTerminalOutput(historyData.lastSnapshot);
      } else {
        const lastParsed = historyData.parsedHistory?.slice().reverse().find((m) => m.role === 'assistant' && m.parsedFrame?.ui);
        if (lastParsed?.parsedFrame?.ui) {
          import('@/services/tml/parser').then(({ StreamingTMLParser }) => {
            const parser = new StreamingTMLParser();
            parser.feed(lastParsed.parsedFrame!.ui!);
            parser.flush();
            setCurrentTerminalOutput(parser.getFrame());
          });
          return;
        }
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

  useEffect(() => {
    if (historyError) {
      if (historyError.message.includes('404')) {
        console.warn('Session expired or not found, resetting...');
        storage.remove('aios_session_id');
        setSession(null);
        setHistorySessionId(null);
        setLoadedSessionId(null);
        refreshSessions();
        return;
      }
      console.error('Failed to load history:', historyError);
      setError(`Failed to load session history: ${historyError.message}`);
    }
  }, [historyError, refreshSessions]);

  useEffect(() => {
    refreshSessions();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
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
    currentMetrics,
    rawStream,
    setInputValue,
    setIsRawMode,
    setIsJsonMode,
    handleNewSession,
    handleSessionSelect,
    handleSubmit,
    refreshSessions,
  };
}
