'use client';

import { useCallback, useEffect, useState } from 'react';
import type { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import { DevTools } from '@/components/devtools';
import { TerminalScreen } from '@/components/TerminalScreen';
import { generateScreenContent } from './actions';
import { SYSTEM_PROMPT, USER_PROMPT } from '@/content/prompts';

export default function Home() {
  const [activeBuffer, setActiveBuffer] = useState<string>('default');
  const [buffers, setBuffers] = useState<
    Record<string, { content: string; messages: UIMessage[] }>
  >({
    default: {
      content: '',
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

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [latency, setLatency] = useState<number>(0);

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
      const response = await generateScreenContent([]);
      const endTime = performance.now();

      setBuffers((prev) => ({
        ...prev,
        [activeBuffer]: {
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
  }, [convertToUIMessages]);

  const setMessagesForActiveBuffer = useCallback(
    (newMessages: UIMessage[]) => {
      setBuffers((prev) => ({
        ...prev,
        [activeBuffer]: { ...prev[activeBuffer], messages: newMessages },
      }));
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

      const updatedMessages = [...messages, newUserMessage];

      // Update local state immediately
      setBuffers((prev) => ({
        ...prev,
        [activeBuffer]: { ...prev[activeBuffer], messages: updatedMessages },
      }));

      try {
        const response = await generateScreenContent(updatedMessages as any);
        const endTime = performance.now();

        setBuffers((prev) => ({
          ...prev,
          [activeBuffer]: {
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
    [messages, activeBuffer, convertToUIMessages]
  );

  useEffect(() => {
    // Initial load: don't auto-refresh, wait for user interaction
  }, []);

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
