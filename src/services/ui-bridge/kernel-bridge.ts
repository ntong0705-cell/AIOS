/**
 * KernelBridge - Connects Kernel and Renderer
 *
 * This bridge acts as the integration layer between the AIOS Kernel (brain)
 * and the Renderer (view). It:
 * 1. Processes user input through the agent
 * 2. Renders VDOM output to ANSI strings
 * 3. Streams ANSI frames for real-time UI updates
 * 4. Manages session lifecycle
 *
 * @example
 * ```typescript
 * const bridge = new KernelBridge();
 * const stream = await bridge.processInput('sess_123', 'Show a welcome screen');
 * // Stream ANSI chunks to client
 * ```
 */

import { StreamingTMLParser } from '@/services/tml/parser';
import type { ISession, IUIState } from '@/schemas/core';
import type { ToolResult } from '@/schemas/agent';
import { cache } from 'react';
import { AIOSAgent, createAgent } from '@/services/kernel/agent';
import { wireTMLDiagnostics } from '@/services/kernel/diagnostics';
import { SessionManager } from '@/services/session/manager';
import { InMemorySessionStore } from '@/services/stores/memory';
import type { LLMTokenEvent } from '@/services/kernel/streaming/types';
import { isThinkingEvent, isToolCallEvent, isToolResultEvent, isFinalEvent, isErrorEvent } from '@/services/kernel/streaming/guards';
import { ServerRenderer, createServerRenderer, createMiniServerRenderer } from './server-renderer';
import type { KernelBridgeConfig, ProcessInputOptions, ProcessInputResult, ProcessInputStreamResult } from './types';
import {
  buildThinkingFrame,
  buildToolCallFrame,
  buildToolResultFrame,
  buildErrorFrame,
} from './frames';
import { registerTMLDebugCommands } from '@/services/vfs/debug-commands';

/**
 * Main bridge class connecting Kernel output to Renderer.
 */
export class KernelBridge {
  private agent: AIOSAgent;
  private renderer: ServerRenderer;
  private sessionManager: SessionManager;
  private config: KernelBridgeConfig;
  private tmlParser: StreamingTMLParser;

  /**
   * Create a new KernelBridge instance.
   */
  constructor(config: KernelBridgeConfig = {}) {
    this.config = config;

    // Wire kernel diagnostics into TML layer
    wireTMLDiagnostics();

    // Wire TML debug commands into VFS
    registerTMLDebugCommands();

    // Initialize agent
    this.agent = createAgent(config.agent);

    // Initialize renderer (server-safe version)
    this.renderer = config.useMiniRenderer
      ? createMiniServerRenderer()
      : createServerRenderer();

    // Initialize TML Parser for streaming
    this.tmlParser = new StreamingTMLParser();

    // Initialize session manager with store
    const store = config.sessionStore ?? new InMemorySessionStore(config.sessionTtlMs);
    this.sessionManager = new SessionManager(store);
  }

  /**
   * Cached session retrieval using React.cache()
   * Prevents duplicate data fetching within the same request in Server Components
   */
  private getCachedSession = cache(async (sessionId: string): Promise<ISession | undefined> => {
    return await this.sessionManager.getSession(sessionId);
  });

  /**
   * Resolve a session from ID or create a new one.
   */
  private async resolveSession(sessionId: string | undefined): Promise<ISession> {
    if (!sessionId) {
      return this.sessionManager.createSession();
    }
    const existing = await this.getCachedSession(sessionId);
    return existing ?? this.sessionManager.createSession();
  }

  /**
   * Process user input and return a stream of ANSI frames.
   *
   * @param sessionId - Existing session ID (optional, creates new if not provided)
   * @param message - User message to process
   * @param options - Processing options
   * @returns Object containing the stream and session info
   */
  async processInput(
    sessionId: string | undefined,
    message: string,
    options: ProcessInputOptions = {}
  ): Promise<ProcessInputResult> {
    const session = await this.resolveSession(sessionId);

    // Create the stream
    const stream = new ReadableStream<Uint8Array>({
      start: async (controller) => {
        try {
          // Send initial "thinking" frame
          if (options.streamFrames !== false) {
            controller.enqueue(this.encode(`A:${this.renderFrame(buildThinkingFrame(session))}`));
          }

          // Process through agent
          const result = await this.agent.process({
            message,
            session,
            context: {
              ...options.context,
              turnCount: session.turnCount,
              theme: session.ui.theme,
            },
          });

          // Handle error case
          if (!result.success) {
            controller.enqueue(this.encode(`A:${this.renderFrame(buildErrorFrame(result.error ?? 'Unknown error'))}`));
            controller.close();
            return;
          }

          // Update session in store
          await this.sessionManager.getStore().save(result.session);

          // Render final frame
          controller.enqueue(this.encode(`A:${this.renderFrame(result.session.ui)}`));

          controller.close();
        } catch (error) {
          // Handle unexpected errors
          const errorMessage = error instanceof Error ? error.message : String(error);
          controller.enqueue(this.encode(`A:${this.renderFrame(buildErrorFrame(errorMessage))}`));
          controller.close();
        }
      },
    });

    return { stream, session };
  }

  /**
   * Get a session by ID.
   */
  async getSession(sessionId: string): Promise<ISession | undefined> {
    return await this.sessionManager.getSession(sessionId);
  }

  /**
   * Create a new session.
   */
  async createSession(context?: Record<string, unknown>): Promise<ISession> {
    return await this.sessionManager.createSession({ context: context as Record<string, any> });
  }

  /**
   * Delete a session.
   */
  async deleteSession(sessionId: string): Promise<void> {
    await this.sessionManager.deleteSession(sessionId);
  }

  /**
   * Get current session count.
   */
  async getSessionCount(): Promise<number> {
    const ids = await this.sessionManager.listSessionIds();
    return ids.length;
  }

  /**
   * Get the agent instance (for advanced use cases).
   */
  getAgent(): AIOSAgent {
    return this.agent;
  }

  /**
   * Get the renderer instance (for advanced use cases).
   */
  getRenderer(): ServerRenderer {
    return this.renderer;
  }

  /**
   * Get the session manager.
   */
  getSessionManager(): SessionManager {
    return this.sessionManager;
  }

  /**
   * Process user input with real-time streaming of intermediate frames.
   */
  async processInputStream(
    sessionId: string | undefined,
    message: string,
    options: ProcessInputOptions = {}
  ): Promise<ProcessInputStreamResult> {
    const session = await this.resolveSession(sessionId);
    this.tmlParser.reset(); // Reset parser for new stream

    let finalSession = session;
    let resolveCompleted: (session: ISession) => void;
    let rejectCompleted: (error: Error) => void;

    const completedPromise = new Promise<ISession>((resolve, reject) => {
      resolveCompleted = resolve;
      rejectCompleted = reject;
    });

    // Create the stream
    const stream = new ReadableStream<Uint8Array>({
      start: async (controller) => {
        try {
          const eventStream = this.agent.processStream(
            {
              message,
              session,
              context: {
                ...options.context,
                turnCount: session.turnCount,
                theme: session.ui.theme,
              },
            },
            {
              emitTokens: true,
              emitThinking: true,
              emitToolCalls: true,
              emitUIUpdates: true,
            }
          );

          for await (const event of eventStream) {
            let frameAnsi: string | null = null;

            if (event.type === 'llm_token') {
              const tokenEvent = event as LLMTokenEvent;
              
              // Route ALL content tokens to the text channel (chat bubble)
              // Frontend's TMLRenderer will handle rendering of tags.
              controller.enqueue(this.encode(`T:${tokenEvent.token}`));

              // Update TML parser state and stream rendered ANSI frames to terminal screen
              this.tmlParser.feed(tokenEvent.token);
              const tmlFrame = this.tmlParser.getFrame();
              
              if (tmlFrame) {
                controller.enqueue(this.encode(`A:${tmlFrame}`));
              }
              continue;
            }

            if (isThinkingEvent(event)) {
              frameAnsi = this.renderFrame(buildThinkingFrame(session, event.thought));
            } else if (isToolCallEvent(event)) {
              frameAnsi = this.renderFrame(buildToolCallFrame(session, event.toolName, event.parameters));
            } else if (isToolResultEvent(event)) {
              frameAnsi = this.renderFrame(buildToolResultFrame(session, event.toolName, event.result as ToolResult));
            } else if (isFinalEvent(event)) {
              finalSession = event.session;
              // Final flush to ensure all tags are rendered in the final state
              this.tmlParser.flush();
              frameAnsi = this.tmlParser.getFrame() || this.renderFrame(event.session.ui);
            } else if (isErrorEvent(event)) {
              frameAnsi = this.renderFrame(buildErrorFrame(event.error));
            }

            if (frameAnsi) {
              controller.enqueue(this.encode(`A:${frameAnsi}`));
            }
          }

          await this.sessionManager.getStore().save(finalSession);
          resolveCompleted(finalSession);
          controller.close();
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          controller.enqueue(this.encode(`A:${this.renderFrame(buildErrorFrame(errorMessage))}`));
          rejectCompleted(error instanceof Error ? error : new Error(errorMessage));
          controller.close();
        }
      },
    });

    return { stream, session, completed: completedPromise };
  }

  // ==========================================
  // Private Methods
  // ==========================================

  /**
   * Render a VDOM state to ANSI string.
   */
  private renderFrame(vdom: IUIState): string {
    try {
      return this.renderer.render(vdom);
    } catch (error) {
      // Fallback to error rendering
      const errorMessage = error instanceof Error ? error.message : String(error);
      return this.renderer.render(buildErrorFrame(errorMessage));
    }
  }

  /** TextEncoder instance for encoding strings to Uint8Array */
  private encoder = new TextEncoder();

  /**
   * Encode string to Uint8Array for streaming.
   */
  private encode(text: string): Uint8Array {
    return this.encoder.encode(text);
  }
}

// ==========================================
// Factory Functions
// ==========================================

/**
 * Create a standard KernelBridge with default configuration.
 */
export function createKernelBridge(config?: KernelBridgeConfig): KernelBridge {
  return new KernelBridge(config);
}

/**
 * Create a mini KernelBridge (30x20 terminal).
 */
export function createMiniKernelBridge(config?: Omit<KernelBridgeConfig, 'useMiniRenderer'>): KernelBridge {
  return new KernelBridge({ ...config, useMiniRenderer: true });
}
