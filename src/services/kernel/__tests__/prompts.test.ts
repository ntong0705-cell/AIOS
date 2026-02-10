/**
 * AIOS Kernel Prompts Tests
 * Tests for system prompts and prompt formatting.
 */

import {
  SYSTEM_PROMPT,
  REACT_PROMPT_TEMPLATE,
  TOOL_DESCRIPTIONS,
  VDOM_SCHEMA_REFERENCE,
  formatReactPrompt,
  getAllToolDescriptions,
  createSystemPrompt,
  COMPACT_SYSTEM_PROMPT,
  formatMetabolismStatus,
  formatSystemMode,
  createCompactPrompt,
} from '@/services/kernel/prompts';

describe('SYSTEM_PROMPT', () => {
  it('should be defined', () => {
    expect(SYSTEM_PROMPT).toBeTruthy();
    expect(typeof SYSTEM_PROMPT).toBe('string');
  });

  it('should contain TML information', () => {
    expect(SYSTEM_PROMPT).toContain('TML');
    // It still mentions VDOM as the rendered output in some places for legacy reasons
    expect(SYSTEM_PROMPT).toContain('VDOM');
    expect(SYSTEM_PROMPT).toContain('box');
    expect(SYSTEM_PROMPT).toContain('text');
  });

  it('should contain tool information', () => {
    expect(SYSTEM_PROMPT).toContain('UPDATE_UI');
    expect(SYSTEM_PROMPT).toContain('EXEC_SYS');
  });

  it('should contain ReAct loop explanation', () => {
    expect(SYSTEM_PROMPT).toContain('Thinking');
    expect(SYSTEM_PROMPT).toContain('Action');
    expect(SYSTEM_PROMPT).toContain('Observation');
  });
});

describe('REACT_PROMPT_TEMPLATE', () => {
  it('should be defined', () => {
    expect(REACT_PROMPT_TEMPLATE).toBeTruthy();
  });

  it('should contain placeholders', () => {
    expect(REACT_PROMPT_TEMPLATE).toContain('{history}');
    expect(REACT_PROMPT_TEMPLATE).toContain('{input}');
    expect(REACT_PROMPT_TEMPLATE).toContain('{tools}');
  });
});

describe('TOOL_DESCRIPTIONS', () => {
  it('should have UPDATE_UI description', () => {
    expect(TOOL_DESCRIPTIONS.UPDATE_UI).toBeDefined();
    expect(TOOL_DESCRIPTIONS.UPDATE_UI.name).toBe('UPDATE_UI');
    expect(TOOL_DESCRIPTIONS.UPDATE_UI.description).toBeTruthy();
  });

  it('should have EXEC_SYS description', () => {
    expect(TOOL_DESCRIPTIONS.EXEC_SYS).toBeDefined();
    expect(TOOL_DESCRIPTIONS.EXEC_SYS.name).toBe('EXEC_SYS');
    expect(TOOL_DESCRIPTIONS.EXEC_SYS.description).toBeTruthy();
  });

  it('should have parameter schemas', () => {
    expect(TOOL_DESCRIPTIONS.UPDATE_UI.parameters).toBeDefined();
    expect(TOOL_DESCRIPTIONS.EXEC_SYS.parameters).toBeDefined();
  });
});

describe('VDOM_SCHEMA_REFERENCE', () => {
  it('should be defined', () => {
    expect(VDOM_SCHEMA_REFERENCE).toBeTruthy();
  });

  it('should contain box schema', () => {
    expect(VDOM_SCHEMA_REFERENCE).toContain('box');
    expect(VDOM_SCHEMA_REFERENCE).toContain('borderStyle');
  });

  it('should contain text schema', () => {
    expect(VDOM_SCHEMA_REFERENCE).toContain('text');
    expect(VDOM_SCHEMA_REFERENCE).toContain('content');
  });
});

describe('formatReactPrompt', () => {
  it('should replace placeholders', () => {
    const prompt = formatReactPrompt({
      history: 'Previous chat',
      input: 'User message',
      tools: 'Tool descriptions',
    });

    expect(prompt).toContain('Previous chat');
    expect(prompt).toContain('User message');
    expect(prompt).toContain('Tool descriptions');
  });

  it('should handle empty values', () => {
    const prompt = formatReactPrompt({
      history: '',
      input: 'Hello',
      tools: '',
    });

    expect(prompt).toContain('Hello');
  });
});

describe('getAllToolDescriptions', () => {
  it('should return all tool descriptions', () => {
    const descriptions = getAllToolDescriptions();
    expect(descriptions).toContain('UPDATE_UI');
    expect(descriptions).toContain('EXEC_SYS');
  });

  it('should include parameter information', () => {
    const descriptions = getAllToolDescriptions();
    expect(descriptions).toContain('root');
    expect(descriptions).toContain('command');
  });
});

describe('createSystemPrompt', () => {
  it('should return base prompt by default', () => {
    const prompt = createSystemPrompt();
    expect(prompt).toBe(SYSTEM_PROMPT);
  });

  it('should include custom instructions', () => {
    const prompt = createSystemPrompt({
      customInstructions: 'Custom rule: be concise',
    });

    expect(prompt).toContain('Custom rule: be concise');
    expect(prompt).toContain(SYSTEM_PROMPT);
  });

  it('should include VDOM schema when requested', () => {
    const prompt = createSystemPrompt({
      includeVDOMSchema: true,
    });

    expect(prompt).toContain(VDOM_SCHEMA_REFERENCE);
  });

  it('should include tool descriptions when requested', () => {
    const prompt = createSystemPrompt({
      includeToolDescriptions: true,
    });

    expect(prompt).toContain('UPDATE_UI');
    expect(prompt).toContain('EXEC_SYS');
  });
});

describe('COMPACT_SYSTEM_PROMPT', () => {
  it('should be defined', () => {
    expect(COMPACT_SYSTEM_PROMPT).toBeTruthy();
    expect(typeof COMPACT_SYSTEM_PROMPT).toBe('string');
  });

  it('should contain symbol notation', () => {
    expect(COMPACT_SYSTEM_PROMPT).toContain('B[');
    expect(COMPACT_SYSTEM_PROMPT).toContain('T[');
    expect(COMPACT_SYSTEM_PROMPT).toContain('L[');
    expect(COMPACT_SYSTEM_PROMPT).toContain('I[');
  });

  it('should contain VFS paths', () => {
    expect(COMPACT_SYSTEM_PROMPT).toContain('/sys/energy');
    expect(COMPACT_SYSTEM_PROMPT).toContain('/sys/heat');
    expect(COMPACT_SYSTEM_PROMPT).toContain('/proc/mode');
  });

  it('should contain system modes', () => {
    expect(COMPACT_SYSTEM_PROMPT).toContain('BOOT');
    expect(COMPACT_SYSTEM_PROMPT).toContain('ROOT');
    expect(COMPACT_SYSTEM_PROMPT).toContain('APP');
    expect(COMPACT_SYSTEM_PROMPT).toContain('INTERRUPT');
  });

  it('should contain action formats', () => {
    expect(COMPACT_SYSTEM_PROMPT).toContain('UPDATE_UI');
    expect(COMPACT_SYSTEM_PROMPT).toContain('EXEC_SYS');
    expect(COMPACT_SYSTEM_PROMPT).toContain('NAVIGATE');
  });
});

describe('formatMetabolismStatus', () => {
  it('should format metabolism status', () => {
    const status = formatMetabolismStatus(85, 23, 12);
    expect(status).toBe('E:85 H:23 L:12');
  });

  it('should round decimal values', () => {
    const status = formatMetabolismStatus(85.7, 23.2, 12.5);
    expect(status).toBe('E:86 H:23 L:13');
  });

  it('should handle zero values', () => {
    const status = formatMetabolismStatus(0, 0, 0);
    expect(status).toBe('E:0 H:0 L:0');
  });

  it('should handle max values', () => {
    const status = formatMetabolismStatus(100, 100, 100);
    expect(status).toBe('E:100 H:100 L:100');
  });
});

describe('formatSystemMode', () => {
  it('should format BOOT mode', () => {
    const mode = formatSystemMode({ type: 'BOOT' });
    expect(mode).toBe('[BOOT]');
  });

  it('should format ROOT mode with view', () => {
    const mode = formatSystemMode({ type: 'ROOT', view: 'dashboard' });
    expect(mode).toBe('[ROOT:dashboard]');
  });

  it('should format ROOT mode without view', () => {
    const mode = formatSystemMode({ type: 'ROOT' });
    expect(mode).toBe('[ROOT:unknown]');
  });

  it('should format APP mode', () => {
    const mode = formatSystemMode({ type: 'APP', appId: 'terminal' });
    expect(mode).toBe('[APP:terminal]');
  });

  it('should format INTERRUPT mode', () => {
    const mode = formatSystemMode({ type: 'INTERRUPT', priority: 2 });
    expect(mode).toBe('[INTERRUPT:2]');
  });

  it('should handle unknown mode', () => {
    const mode = formatSystemMode({ type: 'UNKNOWN' });
    expect(mode).toBe('[UNKNOWN]');
  });
});

describe('createCompactPrompt', () => {
  it('should create compact prompt', () => {
    const prompt = createCompactPrompt({
      mode: { type: 'ROOT', view: 'dashboard' },
      energy: 85,
      heat: 23,
      load: 12,
      turnCount: 5,
      userInput: 'hello',
    });
    expect(prompt).toBe('[ROOT:dashboard] T:5 E:85 H:23 L:12\n> hello');
  });

  it('should include user input', () => {
    const prompt = createCompactPrompt({
      mode: { type: 'BOOT' },
      energy: 100,
      heat: 0,
      load: 0,
      turnCount: 0,
      userInput: 'start system',
    });
    expect(prompt).toContain('> start system');
  });

  it('should format all values correctly', () => {
    const prompt = createCompactPrompt({
      mode: { type: 'APP', appId: 'test' },
      energy: 50.5,
      heat: 25.3,
      load: 10.7,
      turnCount: 3,
      userInput: 'test',
    });
    expect(prompt).toBe('[APP:test] T:3 E:51 H:25 L:11\n> test');
  });
});
