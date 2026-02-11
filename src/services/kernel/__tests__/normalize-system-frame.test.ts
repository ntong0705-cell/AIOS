import { describe, it, expect } from 'vitest';
import { normalizeSystemFrameResponse } from '@/services/kernel/agent-tml';

describe('normalizeSystemFrameResponse', () => {
  it('wraps plain text into a system frame JSON', () => {
    const raw = 'Welcome! AIOS ready.';
    const normalized = normalizeSystemFrameResponse(raw);
    const parsed = JSON.parse(normalized.json);

    expect(parsed.chat).toBe(raw);
    expect(parsed.ui).toMatch(/<Box/);
    expect(parsed.ui).toMatch(/Welcome! AIOS ready\./);
  });

  it('preserves ui/chat when JSON system frame is provided', () => {
    const raw = JSON.stringify({
      thought: 't',
      chat: 'c',
      ui: '<Box><Text>u</Text></Box>',
      action: {},
    });
    const normalized = normalizeSystemFrameResponse(raw);
    const parsed = JSON.parse(normalized.json);

    expect(parsed.chat).toBe('c');
    expect(parsed.ui).toBe('<Box><Text>u</Text></Box>');
  });
});
