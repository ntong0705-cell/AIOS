'use client';

import { useEffect, useState } from 'react';
import { storage } from '@/lib/storage';
import type { APIHistoryResponse, APIHistoryMessage, ChatMessage, ParsedFrame, SessionInfo } from './use-aios-chat';

const STORAGE_KEYS = {
  sessionId: 'aios_session_id',
} as const;

interface UseSessionHistoryResult {
  messages: ChatMessage[];
  loadedSessionId: string | null;
  terminalOutput: string | null;
  jsonFrame: { thought?: string; chat?: string; ui?: string } | null;
  contextPool: unknown | null;
}

interface UseSessionHistoryReturn extends UseSessionHistoryResult {
  isLoading: boolean;
}

/**
 * Helper to convert API history messages to ChatMessage format
 */
function toChatMessages(
  sourceHistory: Array<APIHistoryMessage & { parsedFrame?: ParsedFrame }>,
  now: number
): ChatMessage[] {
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
}

/**
 * Create context pool from history messages
 */
function createContextPoolFromHistory(
  sourceHistory: Array<APIHistoryMessage & { parsedFrame?: ParsedFrame }>
): unknown {
  const historyMessages = toChatMessages(sourceHistory, Date.now());
  const lastAssistant = [...sourceHistory].reverse().find((msg) => msg.role === 'assistant');
  const responseRaw = typeof lastAssistant?.content === 'string' ? lastAssistant.content : '';
  const parsed = lastAssistant?.parsedFrame ?? undefined;

  return {
    requestMessages: historyMessages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    })),
    responseRaw,
    responseFrame: {
      thought: parsed?.thought ?? '',
      chat: parsed?.chat ?? responseRaw,
      ui: parsed?.ui ?? '',
      action: parsed?.action,
    },
  };
}

/**
 * Hook to manage session history loading and processing
 */
export function useSessionHistory(
  historyData: APIHistoryResponse | undefined,
  historySessionId: string | null,
  session: SessionInfo | null,
  loadedSessionId: string | null,
  isLoading: boolean
): UseSessionHistoryReturn {
  const [result, setResult] = useState<UseSessionHistoryResult>({
    messages: [],
    loadedSessionId: null,
    terminalOutput: null,
    jsonFrame: null,
    contextPool: null,
  });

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

      storage.set(STORAGE_KEYS.sessionId, historySessionId);

      let terminalOutput: string | null = null;
      let jsonFrame: { thought?: string; chat?: string; ui?: string } | null = null;

      if (historyData.lastSnapshot) {
        terminalOutput = historyData.lastSnapshot;
      } else {
        const lastParsed = historyData.parsedHistory?.slice().reverse().find(
          (m: { role: string; parsedFrame?: { ui?: string } }) => m.role === 'assistant' && m.parsedFrame?.ui
        );
        if (lastParsed?.parsedFrame?.ui) {
          jsonFrame = {
            thought: lastParsed.parsedFrame?.thought,
            chat: lastParsed.parsedFrame?.chat,
            ui: lastParsed.parsedFrame?.ui,
          };
          // Terminal output will be computed by the consumer
          terminalOutput = null;
        } else {
          const lastAssistantMessage = [...historyMessages].reverse().find(m => m.role === 'assistant');
          if (lastAssistantMessage && lastAssistantMessage.content.includes('<')) {
            // Terminal output will be computed by the consumer
            terminalOutput = null;
          } else {
            terminalOutput = "SESSION LOADED\nREADY.";
          }
        }
      }

      setResult({
        messages: historyMessages,
        loadedSessionId: historySessionId,
        terminalOutput,
        jsonFrame,
        contextPool: restoredContextPool,
      });
    }
  }, [historyData, historySessionId, loadedSessionId, isLoading, session?.id]);

  return {
    ...result,
    isLoading: false,
  };
}

export default useSessionHistory;
