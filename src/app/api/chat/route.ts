import { createOpenAI } from '@ai-sdk/openai';
import { GODAgent } from '@/lib/aios/agent';
import { convertToModelMessages } from 'ai';

const siliconflow = createOpenAI({
  apiKey: process.env.SILICONFLOW_API_KEY,
  baseURL: 'https://api.siliconflow.cn/v1',
});

export const maxDuration = 60;

/**
 * AI SDK 6.0 Industry-Aligned Route
 */
export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    
    // FORCE CHAT MODE explicitly for SiliconFlow
    const model = siliconflow.chat(process.env.MODEL_NAME || 'Pro/MiniMaxAI/MiniMax-M2.1');

    const god = new GODAgent({
      hostId: "global-evolution",
      model: model,
    });

    const modelMessages = await convertToModelMessages(messages);
    const lastMessage = modelMessages[modelMessages.length - 1];
    const history = modelMessages.slice(0, -1);

    const prompt = typeof lastMessage.content === 'string' 
      ? lastMessage.content 
      : lastMessage.content.filter(p => p.type === 'text').map(p => (p as any).text).join('\n');

    const stream = await god.stream(prompt, history);
    return stream.toUIMessageStreamResponse();
  } catch (error) {
    console.error('CHAT_ROUTE_ERROR:', error);
    return new Response(JSON.stringify({ error: (error as any).message }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}