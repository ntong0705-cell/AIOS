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

import type { ISession, IVirtualNode, IUIState } from '../protocol/core';
import type { ToolResult } from '../kernel/types';
import {
  AIOSAgent,
  createAgent,
  createSession,
  updateSessionUI,
  addMessageToHistory,
  createUserMessage,
  InMemorySessionStore,
  SessionManager,
} from '../kernel';
import type { StreamEvent, StreamFrame } from '../kernel/streaming';
import { isThinkingEvent, isToolCallEvent, isToolResultEvent, isFinalEvent, isErrorEvent } from '../kernel/streaming';
import { ServerRenderer, createServerRenderer, createMiniServerRenderer } from './ServerRenderer';

// ==========================================
// Types
// ==========================================

export interface KernelBridgeConfig {
  /** Agent configuration */
  agent?: Parameters<typeof createAgent>[0];
  /** Use mini renderer (30x20) instead of standard (80x24) */
  useMiniRenderer?: boolean;
  /** Custom session store (defaults to InMemorySessionStore) */
  sessionStore?: InMemorySessionStore;
  /** Session TTL in milliseconds (default: 1 hour) */
  sessionTtlMs?: number;
}

export interface ProcessInputOptions {
  /** Stream intermediate frames during processing */
  streamFrames?: boolean;
  /** Context to pass to the agent */
  context?: Record<string, any>;
}

export interface ProcessInputResult {
  /** Readable stream of ANSI chunks */
  stream: ReadableStream<Uint8Array>;
  /** Session information */
  session: ISession;
}

export interface ProcessInputStreamResult {
  /** Readable stream of ANSI chunks with real-time updates */
  stream: ReadableStream<Uint8Array>;
  /** Session information */
  session: ISession;
  /** Promise that resolves when streaming is complete */
  completed: Promise<ISession>;
}

export interface Frame {
  /** ANSI string representation of the frame */
  ansi: string;
  /** Timestamp when frame was generated */
  timestamp: number;
  /** Frame type */
  type: 'thinking' | 'update' | 'final' | 'error';
}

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
    // Get or create session
    let session: ISession;
    if (sessionId) {
      const existing = await this.sessionManager.getSession(sessionId);
      if (existing) {
        session = existing;
      } else {
        // Ignore client-provided ID, create with server-generated ID
        session = await this.sessionManager.createSession();
      }
    } else {
      // Create new session
      session = await this.sessionManager.createSession();
    }

    // Create the stream
    const stream = new ReadableStream<Uint8Array>({
      start: async (controller) => {
        try {
          // Send initial "thinking" frame
          if (options.streamFrames !== false) {
            const thinkingFrame = this.renderThinkingFrame(session);
            controller.enqueue(this.encode(thinkingFrame));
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
            const errorFrame = this.renderErrorFrame(result.error ?? 'Unknown error');
            controller.enqueue(this.encode(errorFrame));
            controller.close();
            return;
          }

          // Update session in store
          await this.sessionManager.getStore().save(result.session);

          // Render final frame
          const finalFrame = this.renderFrame(result.session.ui);
          controller.enqueue(this.encode(finalFrame));

          controller.close();
        } catch (error) {
          // Handle unexpected errors
          const errorMessage = error instanceof Error ? error.message : String(error);
          const errorFrame = this.renderErrorFrame(errorMessage);
          controller.enqueue(this.encode(errorFrame));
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
  async createSession(context?: Record<string, any>): Promise<ISession> {
    return await this.sessionManager.createSession({ context });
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
    // Get or create session
    let session: ISession;
    if (sessionId) {
      const existing = await this.sessionManager.getSession(sessionId);
      if (existing) {
        session = existing;
      } else {
        // Ignore client-provided ID, create with server-generated ID
        session = await this.sessionManager.createSession();
      }
    } else {
      // Create new session
      session = await this.sessionManager.createSession();
    }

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
              emitTokens: false, // Don't emit tokens, just events
              emitThinking: true,
              emitToolCalls: true,
              emitUIUpdates: true,
            }
          );

          // Process events and emit frames
          for await (const event of eventStream) {
            let frame: StreamFrame | null = null;

            if (isThinkingEvent(event)) {
              frame = {
                ansi: this.renderThinkingFrame(session, event.thought),
                timestamp: event.timestamp,
                type: 'thinking',
              };
            } else if (isToolCallEvent(event)) {
              frame = {
                ansi: this.renderToolCallFrame(session, event.toolName, event.parameters),
                timestamp: event.timestamp,
                type: 'update',
                metadata: { toolName: event.toolName },
              };
            } else if (isToolResultEvent(event)) {
              frame = {
                ansi: this.renderToolResultFrame(session, event.toolName, event.result),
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
                ansi: this.renderErrorFrame(event.error),
                timestamp: event.timestamp,
                type: 'error',
              };
            }

            if (frame) {
              controller.enqueue(this.encode(frame.ansi));
            }
          }

          // Save final session state
          await this.sessionManager.getStore().save(finalSession);
          resolveCompleted(finalSession);
          controller.close();
        } catch (error) {
          // Handle unexpected errors
          const errorMessage = error instanceof Error ? error.message : String(error);
          const errorFrame = this.renderErrorFrame(errorMessage);
          controller.enqueue(this.encode(errorFrame));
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
      return this.renderErrorFrame(errorMessage);
    }
  }

  /**
   * Render a "thinking" frame while processing.
   */
  private renderThinkingFrame(session: ISession, thought?: string): string {
    const thinkingVDOM: IUIState = {
      root: {
        type: 'box',
        id: 'thinking',
        props: {
          borderStyle: 'single',
          borderColor: 'yellow',
          title: ' AIOS ',
          flexDirection: 'column',
          padding: 1,
        },
        children: [
          {
            type: 'text',
            id: 'thinking-text',
            props: {
              content: thought || 'Thinking...',
              color: 'yellow',
            },
          },
          {
            type: 'text',
            id: 'session-info',
            props: {
              content: `Session: ${session.id.slice(0, 16)}...`,
              color: 'gray',
            },
          },
        ],
      },
      focusedId: 'thinking',
      theme: session.ui.theme,
      lastUpdated: Date.now(),
    };

    return this.renderFrame(thinkingVDOM);
  }

  /**
   * Render a tool call frame.
   */
  private renderToolCallFrame(
    session: ISession,
    toolName: string,
    parameters: Record<string, any>
  ): string {
    const toolCallVDOM: IUIState = {
      root: {
        type: 'box',
        id: 'tool-call',
        props: {
          borderStyle: 'single',
          borderColor: 'cyan',
          title: ` Calling: ${toolName} `,
          flexDirection: 'column',
          padding: 1,
        },
        children: [
          {
            type: 'text',
            id: 'tool-name',
            props: {
              content: `Executing ${toolName}...`,
              color: 'cyan',
              bold: true,
            },
          },
          {
            type: 'text',
            id: 'tool-params',
            props: {
              content: JSON.stringify(parameters, null, 2).slice(0, 200),
              color: 'gray',
            },
          },
          {
            type: 'text',
            id: 'session-info',
            props: {
              content: `Session: ${session.id.slice(0, 16)}...`,
              color: 'gray',
            },
          },
        ],
      },
      focusedId: 'tool-call',
      theme: session.ui.theme,
      lastUpdated: Date.now(),
    };

    return this.renderFrame(toolCallVDOM);
  }

  /**
   * Render a tool result frame.
   */
  private renderToolResultFrame(
    session: ISession,
    toolName: string,
    result: ToolResult
  ): string {
    const success = result.success;
    const toolResultVDOM: IUIState = {
      root: {
        type: 'box',
        id: 'tool-result',
        props: {
          borderStyle: 'single',
          borderColor: success ? 'green' : 'red',
          title: ` Result: ${toolName} `,
          flexDirection: 'column',
          padding: 1,
        },
        children: [
          {
            type: 'text',
            id: 'tool-status',
            props: {
              content: success ? '✓ Success' : '✗ Failed',
              color: success ? 'green' : 'red',
              bold: true,
            },
          },
          {
            type: 'text',
            id: 'tool-result-data',
            props: {
              content: success
                ? JSON.stringify(result.data, null, 2).slice(0, 200)
                : result.error || 'Unknown error',
              color: success ? 'white' : 'red',
            },
          },
          {
            type: 'text',
            id: 'session-info',
            props: {
              content: `Session: ${session.id.slice(0, 16)}...`,
              color: 'gray',
            },
          },
        ],
      },
      focusedId: 'tool-result',
      theme: session.ui.theme,
      lastUpdated: Date.now(),
    };

    return this.renderFrame(toolResultVDOM);
  }

  /**
   * Render an error frame.
   */
  private renderErrorFrame(errorMessage: string): string {
    const errorVDOM: IUIState = {
      root: {
        type: 'box',
        id: 'error',
        props: {
          borderStyle: 'single',
          borderColor: 'red',
          title: ' Error ',
          flexDirection: 'column',
          padding: 1,
        },
        children: [
          {
            type: 'text',
            id: 'error-title',
            props: {
              content: 'An error occurred:',
              color: 'red',
              bold: true,
            },
          },
          {
            type: 'text',
            id: 'error-message',
            props: {
              content: errorMessage,
              color: 'red',
            },
          },
        ],
      },
      focusedId: 'error',
      theme: 'dark',
      lastUpdated: Date.now(),
    };

    return this.renderFrame(errorVDOM);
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
