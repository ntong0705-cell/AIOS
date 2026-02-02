'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import { DevTools } from '@/components/devtools';
import { TerminalScreen } from '@/components/TerminalScreen';
import { generateScreenContent } from './actions';
import { SYSTEM_PROMPT, USER_PROMPT } from '@/content/prompts';

export default function Home() {
  const [activeBuffer, setActiveBuffer] = useState<string>('default');
  const [buffers, setBuffers] = useState<
    Record<string, { content: string; messages: UIMessage[]; systemPrompt: string }>
  >({
    default: {
      content: '',
      systemPrompt: SYSTEM_PROMPT,
      messages: [
        {
          id: 'system-init',
          role: 'system',
          parts: [{ type: 'text', text: SYSTEM_PROMPT }],
        },
      ],
    },
  });

  const currentBuffer = buffers[activeBuffer] || buffers.default;
  const content = currentBuffer.content;
  const messages = currentBuffer.messages;
  const systemPrompt = currentBuffer.systemPrompt;

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [latency, setLatency] = useState<number>(0);
  const buffersRef = useRef(buffers);

  // Debugging states
  const [showGrid, setShowGrid] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<{
    char: string;
    r: number;
    c: number;
    span: number;
  } | null>(null);

  // Helper to safely convert ModelMessages (from server) to UIMessages (for client)
  const convertToUIMessages = useCallback(
    (modelMessages: any[]): UIMessage[] => {
      return modelMessages.map((msg, i) => {
        const parts =
          msg.parts ||
          (typeof msg.content === 'string'
            ? [{ type: 'text', text: msg.content }]
            : []);
        return {
          id: msg.id || `${Date.now()}-${i}`,
          role: msg.role,
          parts: parts,
        } as UIMessage;
      });
    },
    []
  );

  const refreshContent = useCallback(async () => {
    setIsLoading(true);

    const startTime = performance.now();
    try {
      const response = await generateScreenContent([], systemPrompt);
      const endTime = performance.now();

      setBuffers((prev) => ({
        ...prev,
        [activeBuffer]: {
          ...prev[activeBuffer],
          content: response.content,
          messages: convertToUIMessages(response.messages),
        },
      }));

      setLatency(Math.round(endTime - startTime));
    } catch (error) {
      console.error('Failed to generate content:', error);
    } finally {
      setIsLoading(false);
    }
  }, [convertToUIMessages, systemPrompt, activeBuffer]);

  const setMessagesForActiveBuffer = useCallback(
    (newMessages: UIMessage[] | ((prev: UIMessage[]) => UIMessage[])) => {
      setBuffers((prev) => {
        const currentMsgs = prev[activeBuffer]?.messages || prev.default.messages;
        const resolvedMsgs = typeof newMessages === 'function' ? newMessages(currentMsgs) : newMessages;
        return {
          ...prev,
          [activeBuffer]: { ...prev[activeBuffer], messages: resolvedMsgs },
        };
      });
    },
    [activeBuffer]
  );

  const setSystemPromptForActiveBuffer = useCallback(
    (newPrompt: string | ((prev: string) => string)) => {
      setBuffers((prev) => {
        const currentPrompt = prev[activeBuffer]?.systemPrompt || prev.default.systemPrompt;
        const resolvedPrompt = typeof newPrompt === 'function' ? newPrompt(currentPrompt) : newPrompt;
        return {
          ...prev,
          [activeBuffer]: { ...prev[activeBuffer], systemPrompt: resolvedPrompt },
        };
      });
    },
    [activeBuffer]
  );

  const sendMessage = useCallback(
    async (text: string, role: string = 'user') => {
      if (!text.trim()) return;

      setIsLoading(true);
      const startTime = performance.now();
      const newUserMessage: UIMessage = {
        id: Date.now().toString(),
        role: role as any,
        parts: [{ type: 'text', text }],
      };

      const latestBuffer =
        buffersRef.current[activeBuffer] || buffersRef.current.default;
      const updatedMessages = [...latestBuffer.messages, newUserMessage];

      // Update local state immediately
      setBuffers((prev) => ({
        ...prev,
        [activeBuffer]: { ...prev[activeBuffer], messages: updatedMessages },
      }));

      try {
        const response = await generateScreenContent(updatedMessages as any, systemPrompt);
        const endTime = performance.now();

        setBuffers((prev) => ({
          ...prev,
          [activeBuffer]: {
            ...prev[activeBuffer],
            content: response.content,
            messages: convertToUIMessages(response.messages),
          },
        }));

        setLatency(Math.round(endTime - startTime));
      } catch (error) {
        console.error('Failed to send message:', error);
      } finally {
        setIsLoading(false);
      }
    },
    [activeBuffer, convertToUIMessages, systemPrompt]
  );

  useEffect(() => {
    // Initial load: don't auto-refresh, wait for user interaction
  }, []);

  useEffect(() => {
    buffersRef.current = buffers;
  }, [buffers]);

  const createBuffer = useCallback(() => {
    const name = prompt(
      '新 Buffer 名称:',
      `Task_${Object.keys(buffers).length + 1}`
    );
    if (!name || buffers[name]) return;
    setBuffers((prev) => ({
      ...prev,
      [name]: {
        content: '',
        systemPrompt: SYSTEM_PROMPT,
        messages: [
          {
            id: `system-init-${name}`,
            role: 'system',
            parts: [{ type: 'text', text: SYSTEM_PROMPT }],
          },
        ],
      },
    }));
    setActiveBuffer(name);
  }, [buffers]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-100 p-8 overflow-x-hidden">
      {/* Buffer Taskbar */}
      <div className="fixed top-6 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-white/80 backdrop-blur p-1 border border-zinc-200 shadow-sm z-40 rounded-sm">
        {Object.keys(buffers).map((name) => (
          <button
            key={name}
            onClick={() => setActiveBuffer(name)}
            className={cn(
              'px-3 py-1 text-[10px] font-bold transition-all border',
              activeBuffer === name
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'text-zinc-400 border-transparent hover:border-zinc-200'
            )}
          >
            {name}
          </button>
        ))}
        <button
          onClick={createBuffer}
          className="px-2 py-1 text-zinc-300 hover:text-zinc-900 transition-colors"
        >
          +
        </button>
      </div>

      <div className="relative">
        <TerminalScreen
          content={content}
          width={30}
          height={20}
          showGrid={showGrid}
          onCellHover={setHoveredCell}
        />
        <DevTools
          content={content}
          messages={messages}
          setMessages={setMessagesForActiveBuffer}
          systemPrompt={systemPrompt}
          setSystemPrompt={setSystemPromptForActiveBuffer}
          width={30}
          height={20}
          onRefresh={() => {}} // Removed auto-refresh as per previous instruction
          onSendMessage={sendMessage}
          isLoading={isLoading}
          latency={latency}
          showGrid={showGrid}
          onToggleGrid={() => setShowGrid((v) => !v)}
          hoveredCell={hoveredCell}
        />
      </div>
    </div>
  );
}
