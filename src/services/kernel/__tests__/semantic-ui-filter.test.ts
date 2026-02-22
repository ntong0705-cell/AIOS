import {
  classifySemanticIssue,
  normalizeSemanticUI,
  rewriteAssistantFrameUI,
} from '@/services/kernel/semantic-ui-filter';

describe('semantic-ui-filter', () => {
  it('normalizes invalid align attribute key and token', () => {
    const ui = '<Box align-s="align-c"><Text>Test</Text></Box>';
    const result = normalizeSemanticUI(ui);

    expect(result.normalizedUI).toContain('align="align-c"');
    expect(result.changed).toBe(true);
    expect(result.issues.some((i) => i.kind === 'invalid_attr')).toBe(true);
  });

  it('normalizes invalid height token to default semantic token', () => {
    const ui = '<Box h="h-2"><Text>Test</Text></Box>';
    const result = normalizeSemanticUI(ui);

    expect(result.normalizedUI).toContain('h="h-h"');
    expect(result.issues.some((i) => i.kind === 'invalid_token' && i.detail.includes('h:h-2'))).toBe(true);
  });

  it('flags malformed attributes and strips malformed residue', () => {
    const ui = '<Text c-1" bold="true">X</Text>';
    const result = normalizeSemanticUI(ui);

    expect(result.issues.some((i) => i.kind === 'malformed_attr')).toBe(true);
    expect(result.normalizedUI).toContain('<Text bold="true">');
  });

  it('classifies issues with stable key', () => {
    const key = classifySemanticIssue({
      kind: 'invalid_token',
      detail: 'h:h-2',
      path: 'Box',
    });
    expect(key).toBe('invalid_token:Box:h');
  });

  it('rewrites assistant frame ui when content is json', () => {
    const content = JSON.stringify({ thought: 't', chat: 'c', ui: '<Box></Box>' });
    const next = rewriteAssistantFrameUI(content, '<Box><Text>R</Text></Box>');
    const parsed = JSON.parse(next) as { ui: string };

    expect(parsed.ui).toBe('<Box><Text>R</Text></Box>');
  });
});

