/**
 * TML Bridge - Streaming Integration
 *
 * This bridge connects the TML Agent with the streaming parser to provide
 * real-time ANSI frame generation for terminal output.
 */

import { StreamingTMLParser } from '../tml/parser';
import { TMLAgent, createTMLAgent, createTMLSession } from '../kernel/agent-tml';
import { AnsiBuffer } from '../tml/ansi-buffer';
import type { ITMLState, ANSIFrame } from '../protocol/tml';
import type { ISession } from '../protocol/core';
import type { StreamEvent } from '../kernel/streaming/types';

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

    for await (const event of stream) {
      switch (event.type) {
        case 'llm_token':
          // Real-time parse TML and generate preview frames
          this.parser.feed(event.token);
          yield {
            type: 'tml_partial',
            ansi: this.parser.getFrame(),
            timestamp: Date.now(),
          };
          break;

        case 'final':
          finalSession = event.session;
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
      yield {
        type: 'final',
        ansi: tmlState.ansi,
        timestamp: Date.now(),
        metadata: {
          pixelDensity: tmlState.metadata.pixelDensity,
          visualHeat: tmlState.metadata.visualHeat,
        },
      };
    }
  }

  private generateThinkingFrame(): ANSIFrame {
    const buffer = new AnsiBuffer();
    buffer.writeLine(9, '    Thinking...    ', 8);
    return {
      type: 'thinking',
      ansi: buffer.render(),
      timestamp: Date.now(),
    };
  }

  private generateErrorFrame(error: string): string {
    const lines = [
      '┌─ Error ────────────────────┐',
      `│ ${error.slice(0, 26).padEnd(26)} │`,
      '│                            │',
      '└────────────────────────────┘',
    ];
    return lines.join('\n');
  }
}

// Factory function
export function createTMLBridge(): TMLBridge {
  return new TMLBridgeImpl();
}
