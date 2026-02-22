/**
 * TML Bridge - Streaming Integration
 *
 * This bridge connects the TML Agent with the streaming parser to provide
 * real-time ANSI frame generation for terminal output.
 */

import { StreamingTMLParser } from '@/services/tml/parser';
import { TMLAgent, createTMLAgent, createTMLSession } from '@/services/kernel/agent-tml';
import { AnsiBuffer } from '@/services/tml/ansi-buffer';
import type { ISession } from '@/schemas/core';
import type { ITMLState, ANSIFrame } from '@/schemas/tml';
import type { StreamEvent } from '@/services/kernel/streaming/types';
import type { StyleUsage } from '@/services/tml/style-tracker';

export interface TMLBridge {
  processTML(sessionId: string | undefined, message: string, isInteraction?: boolean): Promise<TMLProcessResult>;
  processTMLStream(sessionId: string | undefined, message: string, isInteraction?: boolean): AsyncGenerator<ANSIFrame>;
}

export interface TMLProcessResult {
  tml: string;
  snapshot: string;
  ansi: string;
  session: ISession;
}

export class TMLBridgeImpl implements TMLBridge {
  private agent: TMLAgent;
  private parser: StreamingTMLParser;
  private sessions: Map<string, ISession>;

  constructor() {
    this.agent = createTMLAgent();
    this.parser = new StreamingTMLParser();
    this.sessions = new Map();
  }

  /**
   * Synchronize bridge parser state with the latest rendered atomic TML.
   * This keeps coordinate->Slot resolution consistent across turns.
   */
  private syncParserFromTML(tml: string | undefined): void {
    if (!tml || typeof tml !== 'string') return;
    this.parser.reset();
    this.parser.feed(tml);
    this.parser.flush();
  }

  /**
   * Get a session by ID.
   * Public API for accessing sessions without breaking encapsulation.
   */
  getSession(id: string): ISession | undefined {
    return this.sessions.get(id);
  }

  /**
   * Set a session.
   * Public API for updating sessions without breaking encapsulation.
   */
  setSession(id: string, session: ISession): void {
    this.sessions.set(id, session);
  }

  /**
   * Get all sessions.
   * Public API for accessing all sessions without breaking encapsulation.
   */
  getAllSessions(): Array<{ id: string; session: ISession }> {
    return Array.from(this.sessions.entries()).map(([id, session]) => ({ id, session }));
  }

  /**
   * Resolve a coordinate to a Ref ID.
   * NEW: Allows mapping user clicks/interactions to Ref elements.
   */
  resolveCoordinateToRef(x: number, y: number): string | undefined {
    const registry = this.parser.getRefRegistry();
    const ref = registry.resolveAt(x, y);
    return ref?.id;
  }

  /**
   * Resolve session from ID or create new one.
   * Private helper to deduplicate session resolution logic.
   */
  private resolveSession(sessionId: string | undefined): { session: ISession; isNew: boolean } {
    let session = sessionId ? this.sessions.get(sessionId) : undefined;
    let isNew = false;
    if (!session) {
      session = createTMLSession();
      this.sessions.set(session.id, session);
      isNew = true;
    }
    return { session, isNew };
  }

  /**
   * Resolve interaction message to a Ref ID if needed.
   * Private helper to deduplicate interaction resolution logic.
   */
  private resolveInteraction(message: string, isInteraction: boolean): string {
    if (!isInteraction) return message;
    const [x, y] = message.split(',').map(Number);
    const id = this.resolveCoordinateToRef(x, y);
    return id || message; // Fallback to raw coords if no ID
  }

  async processTML(sessionId: string | undefined, message: string, isInteraction = false): Promise<TMLProcessResult> {
    // 1. Get or create session
    const { session } = this.resolveSession(sessionId);

    // 2. Resolve interaction if needed
    const finalMessage = this.resolveInteraction(message, isInteraction);

    // 3. Process using TMLAgent
    const result = await this.agent.process({ message: finalMessage, session, isInteraction });

    // 4. Update session
    this.sessions.set(result.session.id, result.session);

    // 5. Extract TML state (access via type assertion since tml is dynamically added)
    const tmlState = (result.session as unknown as { tml: ITMLState }).tml;
    this.syncParserFromTML(tmlState.content);

    return {
      tml: tmlState.content,
      snapshot: tmlState.snapshot,
      ansi: tmlState.ansi,
      session: result.session,
    };
  }

  async *processTMLStream(sessionId: string | undefined, message: string, isInteraction = false): AsyncGenerator<ANSIFrame> {
    // 1. Get or create session
    const { session } = this.resolveSession(sessionId);

    // 2. Resolve interaction if needed
    const finalMessage = this.resolveInteraction(message, isInteraction);

    // 3. Send thinking frame
    yield this.generateThinkingFrame();

    // 4. Use TMLAgent stream processing
    const stream = this.agent.processStream({ message: finalMessage, session, isInteraction });
    let finalSession: ISession | undefined;
    let finalUsage: any = undefined;
    let finalContextPool: any = undefined;
    let accumulatedReasoning = '';

    for await (const event of stream) {
      switch (event.type) {
        case 'llm_token':
          if (event.isThought) {
            accumulatedReasoning += event.token;
          }
          // Just forward the raw token (which is a fragment of the JSON response)
          yield {
            type: 'tml_partial',
            content: event.token,
            timestamp: Date.now(),
          };
          break;

        case 'final':
          finalSession = event.session;
          finalUsage = event.usage;
          finalContextPool = event.contextPool;
          break;

        case 'error':
          yield {
            type: 'error',
            ansi: this.generateErrorFrame(event.error || 'Unknown error'),
            timestamp: Date.now(),
          };
          return;
      }
    }

    // 4. Send final frame
    if (finalSession) {
      this.sessions.set(finalSession.id, finalSession);
      const tmlState = (finalSession as unknown as { tml: ITMLState }).tml;
      this.syncParserFromTML(tmlState.content);

      // NEW: Get active refs and style usage for metadata
      const activeRefs = this.parser.getRefRegistry().getAll().map(r => r.id);
      const styleUsage = this.parser.getStyleUsage();

      yield {
        type: 'final',
        ansi: tmlState.ansi,
        timestamp: Date.now(),
        metadata: {
          pixelDensity: tmlState.metadata.pixelDensity,
          visualHeat: tmlState.metadata.visualHeat,
          activeRefs,           // NEW: Include active refs
          styleHeat: this.calculateStyleHeat(styleUsage),
          usage: finalUsage,
          reasoning: accumulatedReasoning || undefined,
          contextPool: finalContextPool,
        },
      };
    }
  }

  /**
   * Calculate style heat penalty based on style usage.
   * Bright colors and animated effects add to the visual heat.
   */
  private calculateStyleHeat(usage: StyleUsage): number {
    if (usage.totalCells === 0) return 0;

    // Bright colors contribute 50% more heat
    const brightPenalty = (usage.brightColors / usage.totalCells) * 50;

    // Animated effects (blink) contribute 100% more heat
    const effectPenalty = (usage.effects / usage.totalCells) * 100;

    // Base heat from total cells used
    const baseHeat = (usage.totalCells / 600) * 100; // 600 = 30x20 cells

    return Math.min(100, Math.round(baseHeat + brightPenalty + effectPenalty));
  }

  private generateThinkingFrame(): ANSIFrame {
    const buffer = new AnsiBuffer();
    buffer.writeLine(0, 'Thinking...', 0, { color: 'yellow', bold: true });
    return {
      type: 'thinking',
      ansi: buffer.render(),
      timestamp: Date.now(),
    };
  }

  private generateErrorFrame(errorMessage: string): string {
    const buffer = new AnsiBuffer();
    buffer.writeLine(0, 'Error', 0, { color: 'red', bold: true });
    buffer.writeWrapped(0, 1, buffer.width, errorMessage, { color: 'red' });
    return buffer.render();
  }
}

// Factory function
export function createTMLBridge(): TMLBridge {
  return new TMLBridgeImpl();
}
