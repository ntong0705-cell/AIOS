/**
 * AIOS Chat Feature with Metabolism Monitoring
 *
 * Implements the metabolic loop for AIOS:
 * - Energy decays with token consumption (0.1 per token)
 * - Heat increases with reasoning density (+5 per turn)
 * - When energy reaches 0, forces INTERRUPT mode
 */

import { createOpenAI } from '@ai-sdk/openai';
import { streamText, convertToModelMessages } from 'ai';
import { cache } from 'react';
import type { ISession, SystemMode } from '@/schemas/core';
import {
  consumeEnergy,
  increaseHeat,
  isEnergyDepleted,
  forceInterruptMode,
} from '@/services/session/metabolism';
import { createSession, incrementTurn } from '@/services/session/factory';
import { InMemorySessionStore } from '@/services/stores/memory';
import { DrizzleSessionStore } from '@/services/stores/drizzle';
import { initializeDatabase, isDatabaseInitialized } from '@/db';

const siliconflow = createOpenAI({
  apiKey: process.env.SILICONFLOW_API_KEY || process.env.OPENAI_API_KEY,
  baseURL: process.env.AIOS_BASE_URL || 'https://api.siliconflow.cn/v1',
});

export const maxDuration = 60;

// Initialize database if DATABASE_URL is set, otherwise use in-memory store
function createSessionStore() {
  if (process.env.DATABASE_URL) {
    try {
      if (!isDatabaseInitialized()) {
        initializeDatabase({ url: process.env.DATABASE_URL });
      }
      console.log('[AIOS] Using DrizzleSessionStore for persistence');
      return new DrizzleSessionStore();
    } catch (error) {
      console.warn('[AIOS] Failed to initialize DrizzleSessionStore, falling back to InMemorySessionStore:', error);
    }
  }
  console.log('[AIOS] Using InMemorySessionStore');
  return new InMemorySessionStore();
}

const sessionStore = createSessionStore();

/**
 * Metabolism state tracked during streaming
 */
interface MetabolismState {
  energy: number;
  heat: number;
  load: number;
  tokensConsumed: number;
  isInterrupted: boolean;
}

/**
 * Extract session from request or create new one
 * Uses React.cache() to prevent duplicate data fetching in Server Components
 */
async function getOrCreateSession(sessionId?: string): Promise<ISession> {
  if (sessionId) {
    const session = await getCachedSession(sessionId);
    if (session) {
      return session;
    }
  }
  // Create new session with default metabolism
  const newSession = createSession();
  await sessionStore.save(newSession);
  return newSession;
}

/**
 * Cached version of session retrieval using React.cache()
 * Prevents duplicate data fetching within the same request
 */
const getCachedSession = cache(async (sessionId: string): Promise<ISession | undefined> => {
  return await sessionStore.get(sessionId);
});

/**
 * Update session metabolism based on token usage
 */
function updateSessionMetabolism(
  session: ISession,
  tokensUsed: number,
  isTurnComplete: boolean
): { session: ISession; state: MetabolismState } {
  let updatedSession = session;

  // Consume energy based on tokens (0.1 per token)
  updatedSession = consumeEnergy(updatedSession, tokensUsed);

  // Increase heat on each turn (+5, capped at 100)
  if (isTurnComplete) {
    updatedSession = increaseHeat(updatedSession, 5);
  }

  // Check if energy is depleted
  const isInterrupted = isEnergyDepleted(updatedSession);
  if (isInterrupted && updatedSession.mode.type !== 'INTERRUPT') {
    updatedSession = forceInterruptMode(updatedSession);
  }

  return {
    session: updatedSession,
    state: {
      energy: updatedSession.metabolism.energy,
      heat: updatedSession.metabolism.heat,
      load: updatedSession.metabolism.load,
      tokensConsumed: tokensUsed,
      isInterrupted,
    },
  };
}

/**
 * AI SDK 6.0 Industry-Aligned Route with Metabolism Monitoring
 */
export async function POST(req: Request) {
  try {
    const { messages, message, sessionId } = await req.json();

    // Get or create session
    let session = await getOrCreateSession(sessionId);

    // Check if already in INTERRUPT mode
    if (session.mode.type === 'INTERRUPT') {
      return new Response(
        JSON.stringify({
          error: 'System interrupted: Energy depleted',
          mode: session.mode,
          metabolism: session.metabolism,
        }),
        {
          status: 503,
          headers: {
            'Content-Type': 'application/json',
            'X-AIOS-Mode': 'INTERRUPT',
            'X-AIOS-Energy': String(session.metabolism.energy),
            'X-AIOS-Heat': String(session.metabolism.heat),
          },
        }
      );
    }

    // FORCE CHAT MODE explicitly for SiliconFlow
    const model = siliconflow.chat(
      process.env.AIOS_MODEL || process.env.MODEL_NAME || 'Pro/MiniMaxAI/MiniMax-M2.1'
    );

    // Handle both 'messages' (full history) and 'message' (single prompt)
    const inputMessages = messages || (message ? [{ role: 'user', content: message }] : []);
    const modelMessages = await convertToModelMessages(inputMessages);
    
    if (modelMessages.length === 0) {
      return new Response(JSON.stringify({ error: 'No messages provided' }), { status: 400 });
    }

    const lastMessage = modelMessages[modelMessages.length - 1];
    const history = modelMessages.slice(0, -1);

    const prompt =
      typeof lastMessage.content === 'string'
        ? lastMessage.content
        : Array.isArray(lastMessage.content) 
            ? lastMessage.content
                .filter((p) => p.type === 'text')
                .map((p) => (p as any).text)
                .join('\n')
            : '';

    // Track token consumption for metabolism
    let totalTokens = 0;
    let metabolismState: MetabolismState | null = null;

    const result = streamText({
      model,
      messages: [...history, { role: 'user', content: prompt }],
      onStepFinish: async (step) => {
        // Track token usage from step
        const stepTokens = step.usage?.totalTokens ?? 0;
        totalTokens += stepTokens;

        // Update metabolism
        const metabolismResult = updateSessionMetabolism(session, stepTokens, true);
        session = metabolismResult.session;
        metabolismState = metabolismResult.state;

        // Increment turn count on first step (check if this is the first callback)
        if (session.turnCount === 0) {
          session = incrementTurn(session);
        }

        // Save updated session
        await sessionStore.save(session);

        // Log metabolism state
        console.log('[AIOS Metabolism]', {
          sessionId: session.id,
          energy: metabolismResult.state.energy,
          heat: metabolismResult.state.heat,
          load: metabolismResult.state.load,
          tokensConsumed: metabolismResult.state.tokensConsumed,
          isInterrupted: metabolismResult.state.isInterrupted,
          turnCount: session.turnCount,
        });

        // If interrupted, stop processing
        if (metabolismResult.state.isInterrupted) {
          console.log('[AIOS] Energy depleted, forcing INTERRUPT mode');
        }
      },
      onFinish: async (finishResult) => {
        // Final metabolism update with complete token count
        const finalTokens = finishResult.usage?.totalTokens ?? 0;
        const finalMetabolism = updateSessionMetabolism(session, finalTokens, true);
        session = finalMetabolism.session;
        metabolismState = finalMetabolism.state;

        // Save final session state
        await sessionStore.save(session);

        console.log('[AIOS] Stream finished', {
          sessionId: session.id,
          totalTokens: finalTokens,
          finalEnergy: session.metabolism.energy,
          finalHeat: session.metabolism.heat,
          finalMode: session.mode.type,
        });
      },
    });

    // Create response with metabolism headers
    const response = result.toDataStreamResponse();

    // Add metabolism headers to the response
    const headers = new Headers(response.headers);
    headers.set('X-AIOS-Session-Id', session.id);
    headers.set('X-AIOS-Energy', String(session.metabolism.energy));
    headers.set('X-AIOS-Heat', String(session.metabolism.heat));
    headers.set('X-AIOS-Load', String(session.metabolism.load));
    headers.set('X-AIOS-Mode', session.mode.type);
    headers.set('X-AIOS-Turn-Count', String(session.turnCount));
    headers.set('X-AIOS-Tokens-Consumed', String(totalTokens));
    headers.set('X-AIOS-Is-Interrupted', String(metabolismState?.isInterrupted ?? false));

    // Add mode-specific headers
    const modeType = session.mode.type as string;
    if (modeType === 'INTERRUPT') {
      headers.set('X-AIOS-Interrupt-Reason', (session.mode as any).message ?? 'Unknown');
    } else if (modeType === 'APP') {
      headers.set('X-AIOS-App-Id', (session.mode as any).appId ?? '');
    } else if (modeType === 'ROOT') {
      headers.set('X-AIOS-Root-View', (session.mode as any).view ?? '');
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch (error) {
    console.error('CHAT_ROUTE_ERROR:', error);
    return new Response(JSON.stringify({ error: (error as any).message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

/**
 * GET endpoint to check metabolism status
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get('sessionId');

  if (!sessionId) {
    return new Response(
      JSON.stringify({ error: 'sessionId query parameter required' }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  const session = await sessionStore.get(sessionId);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Session not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({
      sessionId: session.id,
      mode: session.mode,
      metabolism: session.metabolism,
      turnCount: session.turnCount,
      context: {
        lastActivity: session.context.lastActivity,
        createdAt: session.context.createdAt,
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-AIOS-Mode': session.mode.type,
        'X-AIOS-Energy': String(session.metabolism.energy),
        'X-AIOS-Heat': String(session.metabolism.heat),
        'X-AIOS-Load': String(session.metabolism.load),
        'X-AIOS-Turn-Count': String(session.turnCount),
      },
    }
  );
}
