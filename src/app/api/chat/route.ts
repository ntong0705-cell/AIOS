import { createOpenAI } from '@ai-sdk/openai';
import { streamText } from 'ai';
import { GENESIS_PROMPT } from '@/lib/aios/genesis-prompt';

// Create a custom provider instance for NVIDIA
const nvidia = createOpenAI({
  apiKey: process.env.NVIDIA_API_KEY,
  baseURL: 'https://integrate.api.nvidia.com/v1',
});

export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages, data } = await req.json();

  // Extract grid snapshot if available from data
  // data comes from the client 'useChat' body or data property if configured
  // For now, let's assume the client appends a system message or we prepend it here.
  // Actually, best practice with AI SDK is to prepend a system message.
  
  const systemMessage = {
    role: 'system',
    content: GENESIS_PROMPT + (data?.gridSnapshot ? `\n\nCURRENT GRID STATE:\n${data.gridSnapshot}` : '')
  };

  const result = streamText({
    model: nvidia('minimaxai/minimax-m2.1'),
    messages: [systemMessage, ...messages],
  });

  return result.toTextStreamResponse();
}
