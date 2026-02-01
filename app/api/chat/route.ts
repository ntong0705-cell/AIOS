import { createOpenAI } from '@ai-sdk/openai';
import { streamText } from 'ai';

// Create a custom provider instance for NVIDIA
const nvidia = createOpenAI({
  apiKey: process.env.NVIDIA_API_KEY,
  baseURL: 'https://integrate.api.nvidia.com/v1',
});

export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages } = await req.json();

  const result = streamText({
    model: nvidia('minimaxai/minimax-m2.1'),
    messages,
  });

  return result.toDataStreamResponse();
}
