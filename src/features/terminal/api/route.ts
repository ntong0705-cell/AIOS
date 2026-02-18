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

import { TMLBridgeImpl } from '@/services/ui-bridge';
import { createTMLSession } from '@/services/kernel';
import type { ISession } from '@/schemas/core';

// Global TML bridge instance
const bridge = new TMLBridgeImpl();

// Constants for input validation
const MAX_MESSAGE_LENGTH = 4000;

/**
 * POST handler for AIOS chat endpoint.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    // Parse request body
    let body: { sessionId?: string; message?: string; isInteraction?: boolean };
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

    const { sessionId, message, isInteraction } = body;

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

    // Resolve or create session before starting stream so response header is always valid.
    let resolvedSession = sessionId ? bridge.getSession(sessionId) : undefined;
    if (!resolvedSession) {
      resolvedSession = createTMLSession();
      bridge.setSession(resolvedSession.id, resolvedSession);
    }
    const activeSessionId = resolvedSession.id;

    const encoder = new TextEncoder();
    const toSSE = (event: string, payload: unknown): Uint8Array => {
      return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    // Process input through TML bridge stream
    const stream = new ReadableStream<Uint8Array>({
      start: async (controller) => {
        try {
          let finalSession: ISession | undefined;

          let lastMetadata: unknown = null;
          let lastContextPool: unknown = null;
          let accumulatedRaw = '';

          controller.enqueue(toSSE('response.started', { sessionId: activeSessionId }));

          for await (const frame of bridge.processTMLStream(activeSessionId, sanitizedMessage, Boolean(isInteraction))) {
            if (frame.type === 'error') {
              const errorMsg = typeof frame.ansi === 'string' ? frame.ansi : 'Internal Kernel Error';
              controller.enqueue(toSSE('response.error', { message: errorMsg }));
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
              accumulatedRaw += frame.content;
              controller.enqueue(
                toSSE('response.output_text.delta', {
                  delta: frame.content,
                })
              );
            }

            if (frame.type === 'final' && frame.metadata) {
              lastMetadata = frame.metadata;
              lastContextPool = frame.metadata.contextPool || null;
              finalSession = bridge.getSession(activeSessionId);
            }
          }

          // Append parsed history as structured event data.
          let parsedHistory: unknown[] = [];
          if (finalSession) {
            parsedHistory = finalSession.history.map((msg) => {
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
          }

          controller.enqueue(
            toSSE('response.completed', {
              sessionId: activeSessionId,
              finalContent: accumulatedRaw,
              metadata: lastMetadata,
              contextPool: lastContextPool,
              parsedHistory,
            })
          );
          controller.close();
        } catch (error) {
          console.error('Stream error:', error);
          controller.enqueue(
            toSSE('response.error', {
              message: error instanceof Error ? error.message : 'Stream error',
            })
          );
          controller.close();
        }
      },
    });

    // Get session for header
    const session = bridge.getSession(activeSessionId);

    // Return streaming response with session ID in header
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Content-Type-Options': 'nosniff',
        'X-Session-ID': session?.id || activeSessionId,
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
      const session = bridge.getSession(sessionId);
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
    } catch {
      return new Response(JSON.stringify({ error: 'Failed to fetch history' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  // Get all available sessions
  const sessions = bridge.getAllSessions().map(({ id }) => ({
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
