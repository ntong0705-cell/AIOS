/**
 * AIOS Terminal Chat Feature
 *
 * POST /api/aios/chat
 *
 * Request body:
 * {
 *   sessionId?: string;  // Optional - reuse existing session or create new
 *   message: string;     // Required - user message to process
 * }
 *
 * Response: ReadableStream of ANSI text chunks
 *
 * @example
 * ```bash
 * curl -X POST http://localhost:3000/api/aios/chat \
 *   -H "Content-Type: application/json" \
 *   -d '{"message":"Show a welcome screen"}'
 * ```
 */

import { TMLBridgeImpl } from '@/services/ui-bridge/tml-bridge';
import type { ISession } from '@/schemas/core';
import { cache } from 'react';

// Global TML bridge instance
const bridge = new TMLBridgeImpl();

// Constants for input validation
const MAX_MESSAGE_LENGTH = 4000;

/**
 * Cached session retrieval using React.cache()
 * Prevents duplicate data fetching within the same request in Server Components
 */
const getCachedSession = cache(async (sessionId: string): Promise<ISession | undefined> => {
  // TMLBridgeImpl stores sessions in memory Map
  return bridge['sessions'].get(sessionId);
});

/**
 * POST handler for AIOS chat endpoint.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    // Parse request body
    let body: { sessionId?: string; message?: string };
    try {
      body = await request.json();
    } catch {
      return new Response(
        JSON.stringify({ error: 'Invalid JSON in request body' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    const { sessionId, message } = body;

    // Validate message
    if (!message || typeof message !== 'string') {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      return new Response(
        JSON.stringify({ error: `Message exceeds ${MAX_MESSAGE_LENGTH} characters` }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Strip control characters except newlines/tabs and trim
    const sanitizedMessage = message.trim().replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

    if (sanitizedMessage === '') {
      return new Response(
        JSON.stringify({ error: 'Message cannot be empty after sanitization' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Process input through TML bridge stream
    const stream = new ReadableStream<Uint8Array>({
      start: async (controller) => {
        try {
          let finalSession: ISession | undefined;

          let lastMetadata: any = null;
          let lastContextPool: any = null;

          for await (const frame of bridge.processTMLStream(sessionId, sanitizedMessage)) {
            const encoder = new TextEncoder();
            
            if (frame.type === 'error') {
              const errorMsg = typeof frame.ansi === 'string' ? frame.ansi : 'Internal Kernel Error';
              controller.enqueue(encoder.encode(`{"error": ${JSON.stringify(errorMsg)}}`));
              controller.close();
              return;
            }

            if (frame.type === 'thinking') {
              // Skip sending separate JSON for thinking to avoid corrupting the stream
              // The LLM will provide its own 'thought' field in the structured output
              continue;
            }

            // In the new protocol, TMLBridge should yield events that we simply forward.
            // If it's a partial token, send it raw.
            if (frame.type === 'tml_partial' && frame.content) {
              controller.enqueue(encoder.encode(frame.content));
            }

            if (frame.type === 'final' && frame.metadata) {
              lastMetadata = frame.metadata;
              lastContextPool = frame.metadata.contextPool || null;
              finalSession = bridge['sessions'].get(
                sessionId || Array.from(bridge['sessions'].keys()).pop() || ''
              );
            }
          }

          // At the very end, if we have metadata, send it as a special final chunk
          // or ideally the LLM already included it if we used structured output correctly.
          // For now, let's stick to raw JSON stream and use a delimiter if needed for metadata.
          if (lastMetadata) {
            const metaString = `\n[METADATA]${JSON.stringify(lastMetadata)}[/METADATA]`;
            controller.enqueue(new TextEncoder().encode(metaString));
          }

          if (lastContextPool) {
            const contextString = `\n[CONTEXT_POOL]${JSON.stringify(lastContextPool)}[/CONTEXT_POOL]`;
            controller.enqueue(new TextEncoder().encode(contextString));
          }

          // Append parsed history so clients can inspect structured frames without a separate GET.
          if (finalSession) {
            const parsedHistory = finalSession.history.map((msg) => {
              if (msg.role !== 'assistant' || typeof msg.content !== 'string') {
                return msg;
              }

              try {
                const parsed = JSON.parse(msg.content);
                return { ...msg, parsedFrame: parsed };
              } catch {
                return msg;
              }
            });

            const historyString = `\n[PARSED_HISTORY]${JSON.stringify(parsedHistory)}[/PARSED_HISTORY]`;
            controller.enqueue(new TextEncoder().encode(historyString));
          }

          controller.close();
        } catch (error) {
          console.error('Stream error:', error);
          controller.error(error);
        }
      },
    });

    // Get session for header
    const session = sessionId
      ? bridge['sessions'].get(sessionId)
      : Array.from(bridge['sessions'].values()).pop();

    // Return streaming response with session ID in header
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'X-Session-ID': session?.id || 'unknown',
        'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN ?? '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  } catch (error) {
    console.error('AIOS Chat API Error:', error);

    const errorMessage = error instanceof Error ? error.message : 'Internal server error';

    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}

/**
 * OPTIONS handler for CORS preflight.
 */
export async function OPTIONS(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN ?? '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  });
}

/**
 * GET handler for health check and history retrieval.
 */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get('sessionId');

  if (sessionId) {
    try {
      const session = bridge['sessions'].get(sessionId);
      if (!session) {
        return new Response(JSON.stringify({ error: 'Session not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const parsedHistory = session.history.map((msg) => {
        if (msg.role !== 'assistant' || typeof msg.content !== 'string') {
          return msg;
        }

        try {
          const parsed = JSON.parse(msg.content);
          return { ...msg, parsedFrame: parsed };
        } catch {
          return msg;
        }
      });

      return new Response(JSON.stringify({
        history: session.history,
        parsedHistory,
        ui: session.ui,
        lastSnapshot: (session as ISession & { lastSnapshot?: string }).lastSnapshot
      }), {
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error) {
      return new Response(JSON.stringify({ error: 'Failed to fetch history' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  // Get all available sessions
  const sessions = Array.from(bridge['sessions'].entries()).map(([id, session]) => ({
    id,
    mtime: Date.now(), // Sessions are in-memory, use current time
  }));

  return new Response(
    JSON.stringify({
      status: 'ok',
      service: 'aios-chat',
      activeSessions: sessions.length,
      lastActiveSessionId: sessions[0]?.id,
      sessions: sessions.sort((a, b) => b.mtime - a.mtime),
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}
