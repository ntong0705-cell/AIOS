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
  frame?: {
    thought?: string;
    chat?: string;
    ui?: string;
    action?: Record<string, unknown>;
  };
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
  parsedHistory?: Array<APIHistoryMessage & { parsedFrame?: { thought?: string; chat?: string; ui?: string; action?: Record<string, unknown> } }>;
  ui?: any;
  lastSnapshot?: string;
}

interface ParsedJsonFrame {
  thought?: string;
  chat?: string;
  ui?: string;
}

interface ContextPoolData {
  requestMessages: Array<{
    role: string;
    content: unknown;
  }>;
  responseRaw: string;
  responseFrame?: {
    thought?: string;
    chat?: string;
    ui?: string;
    action?: Record<string, unknown>;
  };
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
  const [jsonFrame, setJsonFrame] = useState<ParsedJsonFrame | null>(null);
  const [contextPool, setContextPool] = useState<ContextPoolData | null>(null);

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
    setJsonFrame(null);
    setContextPool(null);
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
    setJsonFrame(null);
    setContextPool(null);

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
      let controlBuffer = '';

      const handleParsedHistory = (payload: string) => {
        try {
          const parsed = JSON.parse(payload) as Array<APIHistoryMessage & { parsedFrame?: { thought?: string; chat?: string; ui?: string; action?: Record<string, unknown> } }>;
          const mapped = parsed
            .filter((msg) => msg.role === 'user' || msg.role === 'assistant')
            .map((msg, index) => ({
              id: `msg_hist_${index}_${Date.now()}`,
              role: msg.role === 'assistant' || msg.role === 'user' ? msg.role : 'assistant',
              content: msg.parsedFrame?.chat ?? msg.content,
              reasoning: msg.parsedFrame?.thought,
              frame: msg.parsedFrame
                ? {
                    thought: msg.parsedFrame.thought,
                    chat: msg.parsedFrame.chat,
                    ui: msg.parsedFrame.ui,
                    action: msg.parsedFrame.action,
                  }
                : undefined,
              timestamp: msg.timestamp || Date.now(),
            }));
          setMessages(mapped);

          const lastAssistant = [...parsed].reverse().find((m) => m.role === 'assistant' && m.parsedFrame?.ui);
          if (lastAssistant?.parsedFrame?.ui) {
            setJsonFrame({
              thought: lastAssistant.parsedFrame?.thought,
              chat: lastAssistant.parsedFrame?.chat,
              ui: lastAssistant.parsedFrame?.ui,
            });
            import('@/services/tml/parser').then(({ StreamingTMLParser }) => {
              const parser = new StreamingTMLParser();
              parser.feed(lastAssistant.parsedFrame!.ui!);
              parser.flush();
              setCurrentTerminalOutput(parser.getFrame());
            });
          }
        } catch {}
      };

      const consumeControlBlocks = () => {
        let plainChunk = '';
        const blocks = [
          { open: '[METADATA]', close: '[/METADATA]' },
          { open: '[PARSED_HISTORY]', close: '[/PARSED_HISTORY]' },
          { open: '[CONTEXT_POOL]', close: '[/CONTEXT_POOL]' },
        ] as const;

        while (controlBuffer.length > 0) {
          let nextIndex = -1;
          let nextBlock: (typeof blocks)[number] | null = null;

          for (const block of blocks) {
            const idx = controlBuffer.indexOf(block.open);
            if (idx !== -1 && (nextIndex === -1 || idx < nextIndex)) {
              nextIndex = idx;
              nextBlock = block;
            }
          }

          if (!nextBlock || nextIndex === -1) {
            plainChunk += controlBuffer;
            controlBuffer = '';
            break;
          }

          if (nextIndex > 0) {
            plainChunk += controlBuffer.slice(0, nextIndex);
          }

          const payloadStart = nextIndex + nextBlock.open.length;
          const closeIndex = controlBuffer.indexOf(nextBlock.close, payloadStart);
          if (closeIndex === -1) {
            controlBuffer = controlBuffer.slice(nextIndex);
            break;
          }

          const payload = controlBuffer.slice(payloadStart, closeIndex).trim();
          controlBuffer = controlBuffer.slice(closeIndex + nextBlock.close.length);

          if (!payload) {
            continue;
          }

          if (nextBlock.open === '[METADATA]') {
            try {
              setCurrentMetrics(JSON.parse(payload));
            } catch {}
            continue;
          }

          if (nextBlock.open === '[PARSED_HISTORY]') {
            handleParsedHistory(payload);
            continue;
          }

          if (nextBlock.open === '[CONTEXT_POOL]') {
            try {
              setContextPool(JSON.parse(payload) as ContextPoolData);
            } catch {}
          }
        }

        return plainChunk;
      };
      
      while (true) {
        const { done, value } = await reader.read();
        const chunk = decoder.decode(value || new Uint8Array(), { stream: !done });
        if (chunk) {
          setRawStream((prev) => prev + chunk);
        }

        controlBuffer += chunk;
        const processableChunk = consumeControlBlocks();
        accumulatedRaw += processableChunk;

        try {
          const frame = parse(accumulatedRaw);
          if (frame && typeof frame === 'object') {
            setJsonFrame((prev) => ({
              thought: typeof frame.thought === 'string' ? frame.thought : prev?.thought,
              chat: typeof frame.chat === 'string' ? frame.chat : prev?.chat,
              ui: typeof frame.ui === 'string' ? frame.ui : prev?.ui,
            }));
          }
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
              frame: {
                thought: typeof frame.thought === 'string' ? frame.thought : undefined,
                chat: typeof frame.chat === 'string' ? frame.chat : undefined,
                ui: typeof frame.ui === 'string' ? frame.ui : undefined,
                action: frame.action && typeof frame.action === 'object' ? frame.action as Record<string, unknown> : undefined,
              },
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
          if (finalFrame && typeof finalFrame === 'object') {
            setJsonFrame((prev) => ({
              thought: typeof finalFrame.thought === 'string' ? finalFrame.thought : prev?.thought,
              chat: typeof finalFrame.chat === 'string' ? finalFrame.chat : prev?.chat,
              ui: typeof finalFrame.ui === 'string' ? finalFrame.ui : prev?.ui,
            }));
          }
        } catch {
          try {
            const finalFrame = parse(accumulatedRaw);
            if (finalFrame && typeof finalFrame.chat === 'string') {
              finalChat = finalFrame.chat;
            }
            if (finalFrame && typeof finalFrame === 'object') {
              setJsonFrame((prev) => ({
                thought: typeof finalFrame.thought === 'string' ? finalFrame.thought : prev?.thought,
                chat: typeof finalFrame.chat === 'string' ? finalFrame.chat : prev?.chat,
                ui: typeof finalFrame.ui === 'string' ? finalFrame.ui : prev?.ui,
              }));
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
          .map((msg: APIHistoryMessage & { parsedFrame?: { thought?: string; chat?: string; ui?: string; action?: Record<string, unknown> } }, index: number) => ({
            id: `msg_hist_${index}_${now}`,
            role: msg.role === 'assistant' || msg.role === 'user' ? msg.role : 'assistant',
            content: msg.parsedFrame?.chat ?? msg.content,
            reasoning: msg.parsedFrame?.thought,
            frame: msg.parsedFrame
              ? {
                  thought: msg.parsedFrame.thought,
                  chat: msg.parsedFrame.chat,
                  ui: msg.parsedFrame.ui,
                  action: msg.parsedFrame.action,
                }
              : undefined,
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
          setJsonFrame({
            thought: lastParsed.parsedFrame?.thought,
            chat: lastParsed.parsedFrame?.chat,
            ui: lastParsed.parsedFrame?.ui,
          });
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
    jsonFrame,
    contextPool,
    setInputValue,
    setIsRawMode,
    setIsJsonMode,
    handleNewSession,
    handleSessionSelect,
    handleSubmit,
    refreshSessions,
  };
}
