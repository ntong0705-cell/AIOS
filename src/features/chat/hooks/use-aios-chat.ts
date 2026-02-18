'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import useSWR from 'swr';
import { storage } from '@/lib/storage';
import { parse } from 'partial-json-parser';
import { createPerceptionBlock, dehydrateAssistantContent } from '@/lib/context-utils';
import { buildSystemPrompt } from '@/services/kernel';

// ==========================================
// Types
// ==========================================

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  reasoning?: string;
  metadata?: unknown;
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
  ui?: unknown;
  lastSnapshot?: string;
}

interface ParsedJsonFrame {
  thought?: string;
  chat?: string;
  ui?: string;
}

export type { ParsedJsonFrame };
export type { APIHistoryMessage, APIHistoryResponse };
export type { ParsedFrame };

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
  atomicTML?: string;
  subAgentPool?: Array<{
    name: string;
    requestMessages: Array<{ role: string; content: string; name?: string }>;
    responseRaw: string;
    responseParsed?: any;
  }>;
}

type ParsedFrame = {
  thought?: string;
  chat?: string;
  ui?: string;
  action?: Record<string, unknown>;
};

const STORAGE_KEYS = {
  systemContext: 'aios_system_context',
  extraInstruction: 'aios_extra_instruction',
  sessionId: 'aios_session_id',
} as const;

const normalizeSessionId = (value: string | null): string | null => {
  if (!value) return null;
  const normalized = value.trim();
  if (!normalized || normalized === 'unknown' || normalized === 'null' || normalized === 'undefined') {
    return null;
  }
  return normalized;
};

const parseFrameFromRaw = (raw: string): ParsedFrame | null => {
  try {
    const parsed = parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ParsedFrame) : null;
  } catch {
    return null;
  }
};

const decodeJsonStringFragment = (value: string): string => {
  try {
    return JSON.parse(`"${value}"`);
  } catch {
    return value
      .replace(/\\n/g, '\n')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
};

const extractFieldFromRaw = (raw: string, field: 'chat' | 'thought' | 'ui'): string | null => {
  const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = raw.match(new RegExp(`"${escaped}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)`));
  if (!match) return null;
  return decodeJsonStringFragment(match[1]);
};

const parseSSEBlock = (block: string): { event: string; data: unknown } | null => {
  let event = 'message';
  const dataLines: string[] = [];

  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
      continue;
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) {
    return { event, data: null };
  }

  try {
    return { event, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return null;
  }
};

const toChatMessages = (
  sourceHistory: Array<APIHistoryMessage & { parsedFrame?: ParsedFrame }>,
  now: number
): ChatMessage[] => {
  return sourceHistory
    .filter((msg) => msg.role === 'user' || msg.role === 'assistant')
    .map((msg, index) => ({
      id: `msg_hist_${index}_${now}`,
      role: msg.role as 'user' | 'assistant',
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
      timestamp: msg.timestamp || now,
    }));
};

const buildContextPool = (requestMessages: Array<{ role: string; content: unknown }>): ContextPoolData => ({
  requestMessages,
  responseRaw: '',
  responseFrame: {
    thought: '',
    chat: '',
    ui: '',
  },
});

const createInitialContextPool = (systemPrompt?: string): ContextPoolData => {
  const prompt = systemPrompt || buildSystemPrompt();
  return buildContextPool(createRequestMessagesFromChat([], undefined, undefined, prompt));
};

// Preview-only: mirrors server rules without invoking server-only message builder.
const createRequestMessagesFromChat = (
  history: ChatMessage[],
  currentUserInput?: string,
  currentSnapshot?: string,
  systemPrompt?: string
): Array<{ role: string; content: unknown }> => {
  const prompt = systemPrompt || buildSystemPrompt();
  const requestMessages: Array<{ role: string; content: unknown }> = [
    { role: 'system', content: prompt },
  ];

  for (const msg of history) {
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;
    
    let content = msg.content;
    
    // Client-side Dehydration for accurate Context Pool preview
    if (msg.role === 'assistant' && msg.frame) {
      content = dehydrateAssistantContent({
        chat: msg.frame.chat || '',
        ui: msg.frame.ui || ''
        // thought is offloaded
      });
    }

    requestMessages.push({
      role: msg.role,
      content,
    });
  }

  if (currentUserInput && currentUserInput.trim()) {
    requestMessages.push({ role: 'user', content: currentUserInput });
  }

  // UX preview parity with backend: append one perception snapshot after user
  // from turn 2 onward (first turn has no snapshot injection).
  const hasAssistantHistory = history.some((msg) => msg.role === 'assistant');
  const hasCurrentUserInput = Boolean(currentUserInput && currentUserInput.trim());
  if (hasAssistantHistory && hasCurrentUserInput && currentSnapshot && currentSnapshot.trim().length > 0) {
    requestMessages.push({
      role: 'system',
      content: createPerceptionBlock(currentSnapshot),
    });
  }

  return requestMessages;
};

const createContextPoolFromHistory = (
  sourceHistory: Array<APIHistoryMessage & { parsedFrame?: ParsedFrame }>
): ContextPoolData => {
  const historyMessages = toChatMessages(sourceHistory, Date.now());
  const requestMessages = createRequestMessagesFromChat(historyMessages);
  const lastAssistant = [...sourceHistory].reverse().find((msg) => msg.role === 'assistant');
  const responseRaw = typeof lastAssistant?.content === 'string' ? lastAssistant.content : '';
  const parsed = lastAssistant?.parsedFrame ?? parseFrameFromRaw(responseRaw) ?? undefined;

  return {
    requestMessages,
    responseRaw,
    responseFrame: {
      thought: parsed?.thought ?? '',
      chat: parsed?.chat ?? responseRaw,
      ui: parsed?.ui ?? '',
      action: parsed?.action,
    },
  };
};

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
  const [viewMode, setViewMode] = useState<'normal' | 'raw' | 'json' | 'agent'>('normal');
  const [loadedSessionId, setLoadedSessionId] = useState<string | null>(null);
  const [currentMetrics, setCurrentMetrics] = useState<unknown>(null);
  const [historySessionId, setHistorySessionId] = useState<string | null>(null);
  const [rawStream, setRawStream] = useState<string>('');
  const [jsonFrame, setJsonFrame] = useState<ParsedJsonFrame | null>(null);
  const [contextPool, setContextPool] = useState<ContextPoolData | null>(() => createInitialContextPool());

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

      const idToLoad = targetId || (messages.length === 0 ? (storage.get(STORAGE_KEYS.sessionId) || data.lastActiveSessionId) : null);
      if (idToLoad && (idToLoad !== session?.id || messages.length === 0)) {
        setHistorySessionId(idToLoad);
      }
    }
  }, [messages.length, session?.id, mutateSessions]);

  const handleNewSession = useCallback(() => {
    storage.remove(STORAGE_KEYS.sessionId);
    setSession(null);
    setMessages([]);
    setLoadedSessionId(null);
    setHistorySessionId(null);
    setViewMode('normal');
    setJsonFrame(null);
    setContextPool(createInitialContextPool());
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
    
    const rawContext = storage.get(STORAGE_KEYS.systemContext);
    let systemContext: Record<string, unknown> | undefined;
    if (rawContext) {
      try {
        const parsed = JSON.parse(rawContext);
        if (parsed && typeof parsed === 'object') {
          systemContext = parsed as Record<string, unknown>;
        }
      } catch {}
    }
    const extraInstruction = (storage.get(STORAGE_KEYS.extraInstruction) || '').trim() || undefined;
    const systemPrompt = buildSystemPrompt(systemContext, extraInstruction);

    // Construct initial context pool for immediate feedback in JSON/AGENT modes
    const initialRequestMessages = createRequestMessagesFromChat(
      messages,
      message,
      currentTerminalOutput,
      systemPrompt
    );
    
    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);
    setRawStream('');
    setJsonFrame(null);
    setContextPool(buildContextPool(initialRequestMessages));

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
          context: systemContext,
          extraInstruction,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const newSessionId = normalizeSessionId(response.headers.get('X-Session-ID'));
      if (newSessionId) {
        if (!session || session.id !== newSessionId) {
          setSession({ id: newSessionId, created: !session });
          setLoadedSessionId(newSessionId);
          storage.set(STORAGE_KEYS.sessionId, newSessionId);
        }
      }

      let accumulatedRaw = '';
      const decoder = new TextDecoder();
      let sawUI = false;
      let sawChat = false;
      let sseBuffer = '';
      let activeSessionId = newSessionId || session?.id || null;
      let lastUpdate = 0;
      const UPDATE_THROTTLE = 16; // ~60fps

      const renderFrameUI = (ui: string) => {
        import('@/services/tml/parser').then(({ StreamingTMLParser }) => {
          const parser = new StreamingTMLParser();
          parser.feed(ui);
          parser.flush();
          setCurrentTerminalOutput(parser.getFrame());
        });
      };

      const applyFrame = (frame: ParsedFrame, force = false) => {
        const now = Date.now();
        if (!force && now - lastUpdate <= UPDATE_THROTTLE) {
          return;
        }
        lastUpdate = now;

        const thoughtContent = typeof frame.thought === 'string' ? frame.thought : undefined;
        const chatContent = typeof frame.chat === 'string' ? frame.chat : undefined;

        setJsonFrame((prev) => ({
          thought: thoughtContent ?? prev?.thought,
          chat: chatContent ?? prev?.chat,
          ui: typeof frame.ui === 'string' ? frame.ui : prev?.ui,
        }));

        setContextPool((prev) => ({
          requestMessages: prev?.requestMessages || initialRequestMessages,
          responseRaw: accumulatedRaw,
          responseFrame: frame,
        }));

        if (typeof frame.ui === 'string' && frame.ui.length > 0) {
          sawUI = true;
          renderFrameUI(frame.ui);
        }

        setMessages((prev) => {
          const existing = prev.find((m) => m.id === 'streaming_id');

          const updatedMsg: ChatMessage = {
            id: 'streaming_id',
            role: 'assistant',
            content: chatContent || '',
            reasoning: thoughtContent,
            frame: {
              thought: thoughtContent,
              chat: chatContent,
              ui: typeof frame.ui === 'string' ? frame.ui : undefined,
              action: frame.action && typeof frame.action === 'object' ? frame.action : undefined,
            },
            metadata: currentMetrics || existing?.metadata,
            timestamp: existing?.timestamp || Date.now(),
          };

          if (existing) {
            if (existing.content === (chatContent || '') && existing.reasoning === thoughtContent) {
              return prev;
            }
            return prev.map((m) => (m.id === 'streaming_id' ? updatedMsg : m));
          }
          return [...prev, updatedMsg];
        });

        if (chatContent && chatContent.length > 0) {
          sawChat = true;
        }
      };

      const applyFallback = () => {
        setMessages((prev) => {
          const existing = prev.find((m) => m.id === 'streaming_id');
          const fallbackChat = extractFieldFromRaw(accumulatedRaw, 'chat');
          const fallbackThought = extractFieldFromRaw(accumulatedRaw, 'thought');
          const fallbackUI = extractFieldFromRaw(accumulatedRaw, 'ui');
          const fallbackMsg: ChatMessage = {
            id: 'streaming_id',
            role: 'assistant',
            content: fallbackChat ?? existing?.content ?? '',
            reasoning: fallbackThought ?? existing?.reasoning,
            frame: {
              thought: fallbackThought ?? existing?.frame?.thought,
              chat: fallbackChat ?? existing?.frame?.chat,
              ui: fallbackUI ?? existing?.frame?.ui,
              action: existing?.frame?.action,
            },
            metadata: currentMetrics || existing?.metadata,
            timestamp: existing?.timestamp || Date.now(),
          };
          if (existing) {
            return prev.map((m) => (m.id === 'streaming_id' ? fallbackMsg : m));
          }
          return [...prev, fallbackMsg];
        });
      };

      const processSSEEvent = (eventName: string, payload: unknown) => {
        if (eventName === 'response.started') {
          if (payload && typeof payload === 'object' && 'sessionId' in payload) {
            const startedId = normalizeSessionId((payload as { sessionId?: string | null }).sessionId ?? null);
            if (startedId) {
              activeSessionId = startedId;
              if (!session || session.id !== startedId) {
                setSession({ id: startedId, created: !session });
                setLoadedSessionId(startedId);
                storage.set(STORAGE_KEYS.sessionId, startedId);
              }
            }
          }
          return;
        }

        if (eventName === 'response.output_text.delta') {
          if (payload && typeof payload === 'object' && 'delta' in payload && typeof (payload as { delta: unknown }).delta === 'string') {
            const delta = (payload as { delta: string }).delta;
            accumulatedRaw += delta;
            setRawStream((prev) => prev + delta);

            const frame = parseFrameFromRaw(accumulatedRaw);
            if (frame) {
              applyFrame(frame);
            } else if (accumulatedRaw.trim().length > 0) {
              applyFallback();
            }
          }
          return;
        }

        if (eventName === 'response.completed') {
          if (payload && typeof payload === 'object') {
            const completed = payload as {
              finalContent?: string;
              metadata?: any;
              contextPool?: ContextPoolData;
              parsedHistory?: Array<APIHistoryMessage & { parsedFrame?: ParsedFrame }>;
            };

            if (typeof completed.finalContent === 'string') {
              accumulatedRaw = completed.finalContent;
              setRawStream(completed.finalContent);
            }

            if (completed.metadata) {
              setCurrentMetrics(completed.metadata);
            }

            if (completed.contextPool) {
              setContextPool((prev) => {
                const pool = completed.contextPool!;
                return {
                  ...prev,
                  ...pool,
                  requestMessages: pool.requestMessages || prev?.requestMessages || initialRequestMessages,
                  responseRaw: pool.responseRaw || prev?.responseRaw || '',
                  atomicTML: pool.atomicTML,
                  subAgentPool: pool.subAgentPool,
                };
              });
            }

            if (completed.parsedHistory && completed.parsedHistory.length > 0) {
              const lastAssistant = [...completed.parsedHistory].reverse().find(
                (m) => m.role === 'assistant' && m.parsedFrame?.ui
              );
              if (lastAssistant?.parsedFrame?.ui) {
                sawUI = true;
                renderFrameUI(lastAssistant.parsedFrame.ui);
              }
            }

            // Ensure we save the enriched metadata to the message
            setMessages((prev) => {
              const streamingMsg = prev.find(m => m.id === 'streaming_id');
              if (streamingMsg) {
                return prev.map(m => m.id === 'streaming_id' ? {
                  ...m,
                  metadata: {
                    ...(completed.metadata || {}),
                    atomicTML: completed.contextPool?.atomicTML,
                    subAgentPool: completed.contextPool?.subAgentPool,
                  }
                } : m);
              }
              return prev;
            });
          }

          const finalFrame = parseFrameFromRaw(accumulatedRaw);
          if (finalFrame) {
            applyFrame(finalFrame, true);
          } else if (accumulatedRaw.trim().length > 0) {
            applyFallback();
          }
          return;
        }

        if (eventName === 'response.error') {
          const message = payload && typeof payload === 'object' && 'message' in payload
            ? String((payload as { message?: unknown }).message ?? 'Stream error')
            : 'Stream error';
          throw new Error(message);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        const chunk = decoder.decode(value || new Uint8Array(), { stream: !done });

        if (chunk) {
          sseBuffer += chunk;
          let separatorIndex = sseBuffer.indexOf('\n\n');

          while (separatorIndex !== -1) {
            const block = sseBuffer.slice(0, separatorIndex).trim();
            sseBuffer = sseBuffer.slice(separatorIndex + 2);
            if (block.length > 0) {
              const parsed = parseSSEBlock(block);
              if (parsed) {
                processSSEEvent(parsed.event, parsed.data);
              }
            }
            separatorIndex = sseBuffer.indexOf('\n\n');
          }
        }

        if (done) {
          const trailing = sseBuffer.trim();
          if (trailing.length > 0) {
            const parsed = parseSSEBlock(trailing);
            if (parsed) {
              processSSEEvent(parsed.event, parsed.data);
            }
          }
          break;
        }
      }

      let finalChat: string | null = null;
      if (!sawChat) {
        const finalFrame = parseFrameFromRaw(accumulatedRaw);
        if (finalFrame?.chat) {
          finalChat = finalFrame.chat;
        } else {
          finalChat = extractFieldFromRaw(accumulatedRaw, 'chat');
        }
        if (finalFrame) {
          setJsonFrame((prev) => ({
            thought: finalFrame.thought ?? prev?.thought,
            chat: finalFrame.chat ?? prev?.chat,
            ui: finalFrame.ui ?? prev?.ui,
          }));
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
  }, [inputValue, isLoading, session, mutateSessions, currentMetrics, messages, currentTerminalOutput]);

  // ==========================================
  // Effects
  // ==========================================

  useEffect(() => {
    if (sessionsData?.sessions) {
      setAvailableSessions(sessionsData.sessions);
    }
  }, [sessionsData]);

  // Session history loading effect
  useEffect(() => {
    if (isLoading) return;

    if (historyData && historySessionId && historySessionId === session?.id && historySessionId !== loadedSessionId) {
      const now = Date.now();
      const sourceHistory = (historyData.parsedHistory && historyData.parsedHistory.length > 0)
        ? historyData.parsedHistory
        : historyData.history;
      const historyMessages = toChatMessages(sourceHistory as Array<APIHistoryMessage & { parsedFrame?: ParsedFrame }>, now);
      const restoredContextPool = createContextPoolFromHistory(
        sourceHistory as Array<APIHistoryMessage & { parsedFrame?: ParsedFrame }>
      );

      setMessages(historyMessages);
      setContextPool(restoredContextPool);
      setSession({ id: historySessionId, created: false });
      setLoadedSessionId(historySessionId);
      storage.set(STORAGE_KEYS.sessionId, historySessionId);

      if (historyData.lastSnapshot) {
        setCurrentTerminalOutput(historyData.lastSnapshot);
      } else {
        const lastParsed = historyData.parsedHistory?.slice().reverse().find((m: { role: string; parsedFrame?: { ui?: string } }) => m.role === 'assistant' && m.parsedFrame?.ui);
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
        storage.remove(STORAGE_KEYS.sessionId);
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
    viewMode,
    historyLoading,
    currentMetrics,
    rawStream,
    jsonFrame,
    contextPool,
    setInputValue,
    setViewMode,
    handleNewSession,
    handleSessionSelect,
    handleSubmit,
    refreshSessions,
    handleTerminalClick: async (x: number, y: number) => {
      if (isLoading) return;
      
      // Send a specialized interaction request
      // The backend will resolve (x, y) to a Slot ID using RefRegistry
      // For now, we'll send it as a message with isInteraction: true
      // We pass both the coordinates and the hint that it's a click
      
      const interactionMessage = `${x},${y}`; // Format: x,y
      
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch('/api/aios/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: session?.id,
            message: interactionMessage,
            isInteraction: true,
            context: { interactionType: 'click', x, y },
          }),
        });

        if (!response.ok) throw new Error('Interaction failed');
        
        // Handle response same as handleSubmit...
        // For brevity in this atomic change, we'll trigger a refresh or full submit logic
        // But the key is setting isInteraction: true
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Interaction failed');
      } finally {
        setIsLoading(false);
      }
    }
  };
}
