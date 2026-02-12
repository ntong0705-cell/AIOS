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
  processTML(sessionId: string | undefined, message: string): Promise<TMLProcessResult>;
  processTMLStream(sessionId: string | undefined, message: string): AsyncGenerator<ANSIFrame>;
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
   * Resolve a coordinate to a Ref ID.
   * NEW: Allows mapping user clicks/interactions to Ref elements.
   */
  resolveCoordinateToRef(x: number, y: number): string | undefined {
    const registry = this.parser.getRefRegistry();
    const ref = registry.resolveAt(x, y);
    return ref?.id;
  }

  async processTML(sessionId: string | undefined, message: string): Promise<TMLProcessResult> {
    // 1. Get or create session
    let session = sessionId ? this.sessions.get(sessionId) : undefined;
    if (!session) {
      session = createTMLSession();
      this.sessions.set(session.id, session);
    }

    // 2. Process using TMLAgent
    const result = await this.agent.process({ message, session });

    // 3. Update session
    this.sessions.set(result.session.id, result.session);

    // 4. Extract TML state (access via type assertion since tml is dynamically added)
    const tmlState = (result.session as unknown as { tml: ITMLState }).tml;

    return {
      tml: tmlState.content,
      snapshot: tmlState.snapshot,
      ansi: tmlState.ansi,
      session: result.session,
    };
  }

  async *processTMLStream(sessionId: string | undefined, message: string): AsyncGenerator<ANSIFrame> {
    // 1. Get or create session
    let session = sessionId ? this.sessions.get(sessionId) : undefined;
    if (!session) {
      session = createTMLSession();
      this.sessions.set(session.id, session);
    }

    // 2. Send thinking frame
    yield this.generateThinkingFrame();

    // 3. Use TMLAgent stream processing
    const stream = this.agent.processStream({ message, session });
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
