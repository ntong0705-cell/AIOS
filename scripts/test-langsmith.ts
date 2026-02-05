
import { AIOSKernel } from '../src/aios/kernel/runtime';
import { VercelAIProvider } from '../src/aios/kernel/providers/vercel-ai-sdk';
import * as dotenv from 'dotenv';

dotenv.config();

async function testLangSmith() {
  console.log('--- LangSmith Integration Test ---');
  console.log('LANGSMITH_TRACING:', process.env.LANGSMITH_TRACING);
  console.log('LANGSMITH_PROJECT:', process.env.LANGSMITH_PROJECT);
  
  if (!process.env.LANGSMITH_API_KEY) {
    console.warn('Warning: LANGSMITH_API_KEY is not set. Traces will not be sent to the server.');
  }

  try {
    // 1. Initialize Provider (this uses the wrapped generateObject)
    const provider = new VercelAIProvider({
      model: 'gpt-4o-mini',
      apiKey: process.env.OPENAI_API_KEY || 'dummy-key',
    });

    // 2. Initialize Kernel
    const kernel = new AIOSKernel({
      llmProvider: provider,
    });

    console.log('Kernel initialized with VercelAIProvider (wrapped by LangSmith)');

    // 3. Simulate an action
    // Note: This will attempt a real LLM call if OPENAI_API_KEY is valid.
    // If not, it will fail, but we can catch the error to see where it happens.
    console.log('Processing action...');
    
    try {
      const screen = await kernel.processAction({
        type: 'submit',
        componentId: 'root',
        value: 'LangSmith Test'
      });
      console.log('Action processed successfully. Screen ID:', screen.screenId);
    } catch (e: any) {
      if (e.message.includes('API key')) {
        console.log('Capture expected API Key error (this confirms the wrapped call was reached)');
      } else {
        console.error('Unexpected error during action processing:', e);
      }
    }

    console.log('--- Test Complete ---');
  } catch (error) {
    console.error('Test failed during initialization:', error);
  }
}

testLangSmith();
