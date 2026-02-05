
import { describe, it, expect } from 'vitest';
import { AIOSKernel } from './runtime';
import { VercelAIProvider } from './providers/vercel-ai-sdk';
import { renderToSnapshot } from '../renderer/engine';
import * as dotenv from 'dotenv';

dotenv.config();

describe('AIOS Kernel Runtime Live Test', () => {
  it('should process actions and generate screens with tracing', async () => {
    console.log('--- AIOS Kernel Current State Test ---');
    console.log('Model:', process.env.AIOS_MODEL);
    console.log('Base URL:', process.env.AIOS_BASE_URL);
    console.log('Tracing:', process.env.LANGSMITH_TRACING);

    // 1. Setup Provider with SiliconFlow config from .env
    const provider = new VercelAIProvider({
      model: process.env.AIOS_MODEL || 'Pro/zai-org/GLM-4.7',
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: process.env.AIOS_BASE_URL,
      temperature: 0.7,
    });

    // 2. Initialize Kernel
    const kernel = new AIOSKernel({
      llmProvider: provider,
      systemPrompt: "You are a helpful terminal OS. Respond with valid ScreenDefinition JSON.",
    });

    console.log('\n[1/3] Processing initial action...');
    const screen1 = await kernel.processAction({
      type: 'submit',
      componentId: 'root',
      value: 'Hello, what is your name?'
    });

    expect(screen1).toBeDefined();
    console.log('Screen 1 Generated. Message:', screen1.meta?.message);
    const snapshot1 = renderToSnapshot(screen1);
    console.log('\n--- UI SNAPSHOT ---');
    console.log(snapshot1);
    console.log('------------------\n');

    // 3. Test multi-turn conversation and context preservation
    console.log('[2/3] Processing follow-up action...');
    const screen2 = await kernel.processAction({
      type: 'submit',
      componentId: 'input_1',
      value: 'Can you show me the files in /etc?'
    });

    expect(screen2).toBeDefined();
    console.log('Screen 2 Generated. Message:', screen2.meta?.message);
    const snapshot2 = renderToSnapshot(screen2);
    console.log('\n--- UI SNAPSHOT ---');
    console.log(snapshot2);
    console.log('------------------\n');

    // 4. Check kernel stats
    const stats = kernel.getStats();
    console.log('[3/3] Kernel Stats:', JSON.stringify(stats, null, 2));
    
    expect(stats.messageCount).toBeGreaterThanOrEqual(4);
  }, 60000); // 60s timeout for LLM calls
});
