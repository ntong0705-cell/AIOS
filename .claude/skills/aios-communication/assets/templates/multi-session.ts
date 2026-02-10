#!/usr/bin/env tsx
/**
 * Multi-Session Management Template
 *
 * Demonstrates managing multiple AIOS sessions with context preservation.
 */

import { AIOSAgentSDK } from '../../../../src/services/bridge/sdk';
import * as fs from 'fs';
import * as path from 'path';

const SESSIONS_FILE = path.join(__dirname, '.saved-sessions.json');

interface SavedSession {
  id: string;
  name: string;
  lastUsed: number;
}

class MultiSessionManager {
  private sdk: AIOSAgentSDK;
  private sessions: Map<string, SavedSession> = new Map();

  constructor() {
    this.sdk = new AIOSAgentSDK();
    this.loadSessions();
  }

  private loadSessions(): void {
    try {
      if (fs.existsSync(SESSIONS_FILE)) {
        const data = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8'));
        for (const session of data.sessions) {
          this.sessions.set(session.id, session);
        }
      }
    } catch {
      // Ignore load errors
    }
  }

  private saveSessions(): void {
    try {
      const data = {
        sessions: Array.from(this.sessions.values())
      };
      fs.writeFileSync(SESSIONS_FILE, JSON.stringify(data, null, 2));
    } catch {
      // Ignore save errors
    }
  }

  async createSession(name: string): Promise<string> {
    // Send initial message to create session
    const result = await this.sdk.send('Hello', {
      waitForCompletion: true
    });

    const session: SavedSession = {
      id: result.sessionId,
      name,
      lastUsed: Date.now()
    };

    this.sessions.set(result.sessionId, session);
    this.saveSessions();

    return result.sessionId;
  }

  async sendToSession(
    sessionId: string,
    message: string
  ): Promise<{ success: boolean; output?: string; error?: string }> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { success: false, error: 'Session not found' };
    }

    try {
      const result = await this.sdk.send(message, {
        sessionId,
        waitForCompletion: true,
        timeout: 120000
      });

      session.lastUsed = Date.now();
      this.saveSessions();

      if (result.receipt?.success) {
        return {
          success: true,
          output: result.receipt.snapshot
        };
      } else {
        return {
          success: false,
          error: result.receipt?.error || 'Unknown error'
        };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  listSessions(): SavedSession[] {
    return Array.from(this.sessions.values())
      .sort((a, b) => b.lastUsed - a.lastUsed);
  }

  async getSessionState(sessionId: string) {
    return await this.sdk.getSession(sessionId);
  }

  dispose(): void {
    this.sdk.dispose();
  }
}

// Example usage
async function main() {
  const manager = new MultiSessionManager();

  try {
    // Create or use existing session
    const sessions = manager.listSessions();

    let sessionId: string;
    if (sessions.length === 0) {
      console.log('Creating new session...');
      sessionId = await manager.createSession('My First Session');
      console.log('Created session:', sessionId);
    } else {
      sessionId = sessions[0].id;
      console.log('Using existing session:', sessionId);
    }

    // Send messages
    console.log('\n--- Message 1 ---');
    const result1 = await manager.sendToSession(sessionId, 'Draw a box');
    console.log(result1.success ? result1.output : result1.error);

    console.log('\n--- Message 2 (with context) ---');
    const result2 = await manager.sendToSession(sessionId, 'Add text inside: HELLO');
    console.log(result2.success ? result2.output : result2.error);

    // List all sessions
    console.log('\n--- All Sessions ---');
    for (const session of manager.listSessions()) {
      console.log(`- ${session.name} (${session.id})`);
      console.log(`  Last used: ${new Date(session.lastUsed).toLocaleString()}`);
    }

  } finally {
    manager.dispose();
  }
}

main().catch(console.error);
