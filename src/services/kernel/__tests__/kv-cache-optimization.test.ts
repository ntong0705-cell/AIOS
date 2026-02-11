
import { describe, it, expect } from 'vitest';
import { buildMessages } from '../agent-tml';
import { createTMLSession } from '../agent-tml';
import { createUserMessage, createAssistantMessage } from '../../session/mutations';
import type { ISession } from '@/schemas/core';

describe('KV Cache Optimization Logic', () => {
  it('should correctly build messages with historic snapshots in Append mode', () => {
    // 1. Setup a session with history that contains snapshots
    let session = createTMLSession();
    
    // Round 1
    const userMsg1 = createUserMessage('Message 1');
    (userMsg1 as any).snapshot = 'SNAPSHOT_1';
    session.history.push(userMsg1);
    session.history.push(createAssistantMessage('Response 1'));
    
    // Round 2
    const userMsg2 = createUserMessage('Message 2');
    (userMsg2 as any).snapshot = 'SNAPSHOT_2';
    session.history.push(userMsg2);
    session.history.push(createAssistantMessage('Response 2'));

    // 2. Build messages for the current (3rd) turn
    const currentInput = 'Message 3';
    const currentSnapshot = 'SNAPSHOT_CURRENT';
    
    const messages = buildMessages(
      session,
      currentInput,
      currentSnapshot,
      undefined, // context
      10,        // maxHistoryMessages
      undefined, // extraInstruction
      'system'   // instructionRole
    );

    // 3. Verify the sequence
    // Expected order:
    // 0: System Prompt
    // 1: User Message 1
    // 2: Snapshot 1 (System)
    // 3: Assistant Message 1
    // 4: User Message 2
    // 5: Snapshot 2 (System)
    // 6: Assistant Message 2
    // 7: User Message 3 (Current)
    // 8: Snapshot Current (System - injected by injectSnapshot at 'end')

    expect(messages[0].role).toBe('system');
    
    // Round 1 check
    expect(messages[1].role).toBe('user');
    expect(messages[1].content).toBe('Message 1');
    expect(messages[2].role).toBe('system');
    expect(messages[2].content).toContain('SNAPSHOT_1');
    expect(messages[3].role).toBe('assistant');
    expect(messages[3].content).toBe('Response 1');

    // Round 2 check
    expect(messages[4].role).toBe('user');
    expect(messages[4].content).toBe('Message 2');
    expect(messages[5].role).toBe('system');
    expect(messages[5].content).toContain('SNAPSHOT_2');
    expect(messages[6].role).toBe('assistant');
    expect(messages[6].content).toBe('Response 2');

    // Current Round check
    expect(messages[7].role).toBe('user');
    expect(messages[7].content).toBe('Message 3');
    
    // Final Snapshot (The optimization: it's at the VERY END)
    expect(messages[messages.length - 1].role).toBe('system');
    expect(messages[messages.length - 1].content).toContain('SNAPSHOT_CURRENT');
    
    // Verify it's not at index 1 anymore (Legacy mode)
    expect(messages[1].content).not.toContain('SNAPSHOT_CURRENT');
  });
});
