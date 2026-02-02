'use server';

import { generateText, type ModelMessage } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { SYSTEM_PROMPT, USER_PROMPT } from '@/content/prompts';

const nvidia = createOpenAI({
  apiKey: process.env.NVIDIA_API_KEY,
  baseURL: 'https://integrate.api.nvidia.com/v1',
});

export interface ScreenResponse {
  content: string;
  messages: ModelMessage[];
}

export async function generateScreenContent(
  existingMessages: ModelMessage[] = []
): Promise<ScreenResponse> {
  const messages: ModelMessage[] =
    existingMessages.length > 0
      ? existingMessages
      : [{ role: 'user', content: USER_PROMPT }];

  const { text } = await generateText({
    model: nvidia.chat('minimaxai/minimax-m2.1'),
    system: SYSTEM_PROMPT,
    messages,
  });

  // 1. Remove thinking blocks
  let processed = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

  // 2. Extract content from code block (``` ... ```)
  const codeBlockMatch =
    processed.match(/```(?:\w+)?\n([\s\S]*?)```/) ||
    processed.match(/```([\s\S]*?)```/);

  let content = processed;
  if (codeBlockMatch) {
    content = codeBlockMatch[1].trim();
  }

  const finalMessages: ModelMessage[] =
    existingMessages.length === 0
      ? [
          { role: 'system', content: SYSTEM_PROMPT },
          ...messages,
          { role: 'assistant', content: text },
        ]
      : [...existingMessages, { role: 'assistant', content: text }];

  return {
    content,
    messages: finalMessages,
  };
}
