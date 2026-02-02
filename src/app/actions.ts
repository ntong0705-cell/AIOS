'use server';

import { generateText, type ModelMessage } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { SYSTEM_PROMPT, USER_PROMPT } from '@/content/prompts';
import fs from 'fs';
import path from 'path';

const nvidia = createOpenAI({
  apiKey: process.env.NVIDIA_API_KEY,
  baseURL: 'https://integrate.api.nvidia.com/v1',
});

export interface ScreenResponse {
  content: string;
  messages: ModelMessage[];
}

export async function saveSystemPrompt(newPrompt: string) {
  const filePath = path.join(process.cwd(), 'src/content/prompts.ts');
  
  let existingContent = '';
  try {
    existingContent = fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    // If file doesn't exist, use a default template
    existingContent = `export const SYSTEM_PROMPT = \`\`;\nexport const USER_PROMPT = \`\`;`;
  }

  // Extract USER_PROMPT using regex to preserve it
  const userPromptMatch = existingContent.match(/export const USER_PROMPT = `([\s\S]*?)`;/);
  const userPromptValue = userPromptMatch ? userPromptMatch[1] : '';

  const content = `export const SYSTEM_PROMPT = \`${newPrompt.replace(/`/g, '\\`').replace(/\${/g, '\\${')}\`;

export const USER_PROMPT = \`${userPromptValue}\`;
`;
  fs.writeFileSync(filePath, content, 'utf8');
  return { success: true };
}

export async function generateScreenContent(
  existingMessages: ModelMessage[] = [],
  customSystemPrompt?: string,
  customUserPrompt?: string
): Promise<ScreenResponse> {
  const systemPrompt = customSystemPrompt || SYSTEM_PROMPT;

  const messages: ModelMessage[] =
    existingMessages.length > 0
      ? existingMessages
      : [{ role: 'user', content: customUserPrompt || USER_PROMPT }];

  const { text } = await generateText({
    model: nvidia.chat('minimaxai/minimax-m2.1'),
    system: systemPrompt,
    messages,
  });

  // 1. Extract content from code block (``` ... ```)
  // We don't remove thinking blocks from 'text' here because we want to see them in the history
  let processed = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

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
          { role: 'system', content: systemPrompt },
          ...messages,
          { role: 'assistant', content: text },
        ]
      : [...existingMessages, { role: 'assistant', content: text }];

  return {
    content,
    messages: finalMessages,
  };
}
