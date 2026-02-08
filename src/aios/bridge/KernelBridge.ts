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

import type { ISession, IUIState } from '../protocol';
import type { ToolResult } from '../kernel/types';
import {
  AIOSAgent,
  createAgent,
  InMemorySessionStore,
  SessionManager,
} from '../kernel';
import type { StreamFrame } from '../kernel/streaming/types';
import { isThinkingEvent, isToolCallEvent, isToolResultEvent, isFinalEvent, isErrorEvent } from '../kernel/streaming/guards';
import { ServerRenderer, createServerRenderer, createMiniServerRenderer } from './ServerRenderer';
import type { KernelBridgeConfig, ProcessInputOptions, ProcessInputResult, ProcessInputStreamResult } from './types';
import {
  buildThinkingFrame,
  buildToolCallFrame,
  buildToolResultFrame,
  buildErrorFrame,
} from './frames';

// ==========================================
// KernelBridge Implementation
// ==========================================

/**
 * Main bridge class connecting Kernel output to Renderer.
 *
 * This class orchestrates the flow:
 * User Input -> Agent Processing -> VDOM Updates -> ANSI Rendering -> Stream Output
 */
export class KernelBridge {
  private agent: AIOSAgent;
  private renderer: ServerRenderer;
  private sessionManager: SessionManager;
  private config: KernelBridgeConfig;

  /**
   * Create a new KernelBridge instance.
   */
  constructor(config: KernelBridgeConfig = {}) {
    this.config = config;

    // Initialize agent
    this.agent = createAgent(config.agent);

    // Initialize renderer (server-safe version)
    this.renderer = config.useMiniRenderer
      ? createMiniServerRenderer()
      : createServerRenderer();

    // Initialize session manager with store
    const store = config.sessionStore ?? new InMemorySessionStore(config.sessionTtlMs);
    this.sessionManager = new SessionManager(store);
  }

  /**
   * Resolve a session from ID or create a new one.
   */
  private async resolveSession(sessionId: string | undefined): Promise<ISession> {
    if (!sessionId) {
      return this.sessionManager.createSession();
    }
    const existing = await this.sessionManager.getSession(sessionId);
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
            controller.enqueue(this.encode(this.renderFrame(buildThinkingFrame(session))));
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
            controller.enqueue(this.encode(this.renderFrame(buildErrorFrame(result.error ?? 'Unknown error'))));
            controller.close();
            return;
          }

          // Update session in store
          await this.sessionManager.getStore().save(result.session);

          // Render final frame
          controller.enqueue(this.encode(this.renderFrame(result.session.ui)));

          controller.close();
        } catch (error) {
          // Handle unexpected errors
          const errorMessage = error instanceof Error ? error.message : String(error);
          controller.enqueue(this.encode(this.renderFrame(buildErrorFrame(errorMessage))));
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
   *
   * This method streams ANSI frames in real-time as the agent processes:
   * - 'thinking' frame: Initial processing state
   * - 'tool_call' frame: When a tool is invoked
   * - 'tool_result' frame: When a tool execution completes
   * - 'final' frame: Final UI state
   * - 'error' frame: If an error occurs
   *
   * @param sessionId - Existing session ID (optional, creates new if not provided)
   * @param message - User message to process
   * @param options - Processing options
   * @returns Object containing the stream, session info, and completion promise
   *
   * @example
   * ```typescript
   * const { stream, session, completed } = await bridge.processInputStream(
   *   'sess_123',
   *   'Show a welcome screen'
   * );
   *
   * // Read from stream
   * const reader = stream.getReader();
   * while (true) {
   *   const { done, value } = await reader.read();
   *   if (done) break;
   *   process.stdout.write(value);
   * }
   *
   * // Wait for completion
   * const finalSession = await completed;
   * ```
   */
  async processInputStream(
    sessionId: string | undefined,
    message: string,
    options: ProcessInputOptions = {}
  ): Promise<ProcessInputStreamResult> {
    const session = await this.resolveSession(sessionId);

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
          // Get the streaming generator from the agent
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
              emitTokens: true, // Now we want tokens!
              emitThinking: true,
              emitToolCalls: true,
              emitUIUpdates: true,
            }
          );

          // Process events and emit frames
          for await (const event of eventStream) {
            let frame: StreamFrame | null = null;

            if (event.type === 'llm_token') {
              // Only stream thoughts to the 'T:' (Chat) channel
              // Actions (TML/JSON) are filtered out to avoid JSON clutter in chat history
              const tokenEvent = event as LLMTokenEvent;
              if (tokenEvent.isThought !== false) {
                controller.enqueue(this.encode(`T:${tokenEvent.token}`));
              }
              continue;
            }

            if (isThinkingEvent(event)) {
              frame = {
                ansi: this.renderFrame(buildThinkingFrame(session, event.thought)),
                timestamp: event.timestamp,
                type: 'thinking',
              };
            } else if (isToolCallEvent(event)) {
              frame = {
                ansi: this.renderFrame(buildToolCallFrame(session, event.toolName, event.parameters)),
                timestamp: event.timestamp,
                type: 'update',
                metadata: { toolName: event.toolName },
              };
            } else if (isToolResultEvent(event)) {
              frame = {
                ansi: this.renderFrame(buildToolResultFrame(session, event.toolName, event.result as ToolResult)),
                timestamp: event.timestamp,
                type: 'update',
                metadata: { toolName: event.toolName },
              };
            } else if (isFinalEvent(event)) {
              finalSession = event.session;
              frame = {
                ansi: this.renderFrame(event.session.ui),
                timestamp: event.timestamp,
                type: 'final',
              };
            } else if (isErrorEvent(event)) {
              frame = {
                ansi: this.renderFrame(buildErrorFrame(event.error)),
                timestamp: event.timestamp,
                type: 'error',
              };
            }

            if (frame) {
              // Stream ANSI frames with 'A:' prefix
              controller.enqueue(this.encode(`A:${frame.ansi}`));
            }
          }

          // Save final session state
          await this.sessionManager.getStore().save(finalSession);
          resolveCompleted(finalSession);
          controller.close();
        } catch (error) {
          // Handle unexpected errors
          const errorMessage = error instanceof Error ? error.message : String(error);
          controller.enqueue(this.encode(this.renderFrame(buildErrorFrame(errorMessage))));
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
