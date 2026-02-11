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

import { KernelBridge } from '@/services/ui-bridge';
import { FileSessionStore } from '@/services/stores/file';
import type { ISession } from '@/schemas/core';
import { cache } from 'react';

// Global bridge instance using FileSessionStore for persistence and shared memory
const bridge = new KernelBridge({
  sessionStore: new FileSessionStore()
});

// Constants for input validation
const MAX_MESSAGE_LENGTH = 4000;

/**
 * Cached session retrieval using React.cache()
 * Prevents duplicate data fetching within the same request in Server Components
 */
const getCachedSession = cache(async (sessionId: string): Promise<ISession | undefined> => {
  return await bridge.getSession(sessionId);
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

    // Process input through bridge and get result (stream + session)
    const result = await bridge.processInputStream(sessionId, sanitizedMessage);

    // Return streaming response with session ID in header
    return new Response(result.stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'X-Session-ID': result.session.id,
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
      const session = await getCachedSession(sessionId);
      if (!session) {
        return new Response(JSON.stringify({ error: 'Session not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({
        history: session.history,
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

  // Parallelize independent async operations
  const [sessionCount, ids] = await Promise.all([
    bridge.getSessionCount(),
    bridge.getSessionManager().listSessionIds().catch(() => [] as string[])
  ]);

  // Get all available sessions with metadata using async file operations
  let availableSessions: Array<{ id: string, mtime: number }> = [];
  try {
    const fs = await import('fs/promises');
    const path = await import('path');

    const sessionStats = await Promise.all(
      ids.map(async (id) => {
        try {
          const stats = await fs.stat(path.join('aios_bus/sessions', `${id}.json`));
          return { id, mtime: stats.mtimeMs };
        } catch (e) {
          return { id, mtime: 0 };
        }
      })
    );

    availableSessions = sessionStats.sort((a, b) => b.mtime - a.mtime);
  } catch (e) {
    // Silently handle errors and return empty sessions list
  }

  return new Response(
    JSON.stringify({
      status: 'ok',
      service: 'aios-chat',
      activeSessions: sessionCount,
      lastActiveSessionId: availableSessions[0]?.id,
      sessions: availableSessions
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}
