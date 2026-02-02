'use client';

import { useState, useEffect, useCallback } from 'react';
import { TerminalScreen } from '@/components/TerminalScreen';
import { DevTools } from '@/components/DevTools';
import { generateScreenContent } from './actions';
import type { ModelMessage } from 'ai';

export default function Home() {
  const [content, setContent] = useState<string>('');

  const [messages, setMessages] = useState<ModelMessage[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [latency, setLatency] = useState<number>(0);

  const refreshContent = useCallback(async () => {
    setIsLoading(true);

    const startTime = performance.now();

    try {
      const response = await generateScreenContent();

      const endTime = performance.now();

      // Batch updates

      setContent(response.content);

      setMessages(response.messages);

      setLatency(Math.round(endTime - startTime));
    } catch (error) {
      console.error('Failed to generate content:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim()) return;

      setIsLoading(true);

      const startTime = performance.now();

      const newUserMessage: ModelMessage = { role: 'user', content: text };

      const updatedMessages = [...messages, newUserMessage];

      setMessages(updatedMessages);

      try {
        const response = await generateScreenContent(updatedMessages);

        const endTime = performance.now();

        // Batch updates

        setContent(response.content);

        setMessages(response.messages);

        setLatency(Math.round(endTime - startTime));
      } catch (error) {
        console.error('Failed to send message:', error);
      } finally {
        setIsLoading(false);
      }
    },
    [messages]
  );

  useEffect(() => {
    refreshContent();
  }, [refreshContent]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-100 p-8 overflow-x-hidden">
      <div className="relative">
        {/* Screen centered */}

        <TerminalScreen content={content} width={30} height={20} />

        <DevTools
          content={content}
          messages={messages}
          width={30}
          height={20}
          onRefresh={refreshContent}
          onSendMessage={sendMessage}
          isLoading={isLoading}
          latency={latency}
        />
      </div>
    </div>
  );
}
