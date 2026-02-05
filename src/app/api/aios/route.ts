import { NextRequest, NextResponse } from 'next/server';
import { getKernelInstance } from '@/aios/kernel';
import { renderToSnapshot } from '@/aios/renderer/engine';
import { ScreenDefinition, UserAction } from '@/aios/protocol/schema';

// Helper to serialize/deserialize messages if needed
import {
  HumanMessage,
  AIMessage,
  SystemMessage,
  BaseMessage,
} from '@langchain/core/messages';

// Message type mapping for deserialization
const MESSAGE_TYPE_MAP: Record<string, (content: string) => BaseMessage> = {
  user: (c) => new HumanMessage(c),
  assistant: (c) => new AIMessage(c),
  system: (c) => new SystemMessage(c),
  human: (c) => new HumanMessage(c),
  ai: (c) => new AIMessage(c),
};

function restoreMessages(rawMessages: any[]): BaseMessage[] {
  return rawMessages.map((msg) => {
    // Try role-based mapping first (Vercel AI SDK format)
    const role = msg.role || msg.type;
    if (role && MESSAGE_TYPE_MAP[role]) {
      return MESSAGE_TYPE_MAP[role](msg.content);
    }
    return new HumanMessage(JSON.stringify(msg)); // Fallback
  });
}

/**
 * POST handler for AIOS API
 * Uses singleton kernel instance to prevent duplicate initialization
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, history, currentScreenId, screenData, sessionId } = body;

    console.log(
      `[AIOS API] Request: ${action?.type || 'initial'} - Screen: ${currentScreenId}`
    );

    // Check environment variables
    if (!process.env.OPENAI_API_KEY) {
      console.error('[AIOS API] Missing OPENAI_API_KEY');
      return NextResponse.json(
        { error: 'System configuration error: Missing API Key' },
        { status: 500 }
      );
    }

    // 1. Get or create Kernel (singleton pattern)
    console.log('[AIOS API] Getting Kernel instance...');
    const kernel = getKernelInstance();

    // 2. Hydrate State
    if (history || currentScreenId || sessionId) {
      console.log('[AIOS API] Hydrating State...');
      const stateToHydrate: any = {};
      if (history) stateToHydrate.messages = restoreMessages(history);
      if (currentScreenId) stateToHydrate.currentScreenId = currentScreenId;
      if (screenData) stateToHydrate.screenData = screenData;
      if (sessionId) stateToHydrate.session = { id: sessionId };

      kernel.hydrate(stateToHydrate);
    }

    // 3. Process Action
    let nextScreen: ScreenDefinition;
    if (action) {
      console.log('[AIOS API] Processing Action...');
      nextScreen = await kernel.processAction(action as UserAction);
    } else {
      console.log('[AIOS API] Getting Initial Screen...');
      nextScreen = kernel.getCurrentScreen();
    }

    // 4. Render Snapshot
    console.log('[AIOS API] Rendering Snapshot...');
    const snapshot = renderToSnapshot(nextScreen, { stripAnsi: true });
    console.log('[AIOS API] Rendering Complete.');

    // 5. Return State Payload
    const fullState = kernel.getState();

    // We need to serialize messages to plain JSON for transport
    const serializedHistory = fullState.messages.map((m) => ({
      role: m._getType() === 'human' ? 'user' : 'assistant',
      content: m.content,
      type: m._getType(),
    }));

    // Include enhanced state information
    return NextResponse.json({
      snapshot,
      screenData: nextScreen,
      screenId: fullState.currentScreenId,
      history: serializedHistory,
      meta: nextScreen.meta,
      sessionId: fullState.session.id,
      stats: {
        reasoningSteps: fullState.reasoningSteps.length,
        toolCalls: fullState.toolCalls.length,
        requestCount: fullState.session.requestCount,
      },
    });
  } catch (error: any) {
    console.error('AIOS API Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

/**
 * GET handler for kernel status
 */
export async function GET() {
  try {
    const kernel = getKernelInstance();
    const stats = kernel.getStats();

    return NextResponse.json({
      status: 'ok',
      stats,
    });
  } catch (error: any) {
    console.error('AIOS API Status Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
