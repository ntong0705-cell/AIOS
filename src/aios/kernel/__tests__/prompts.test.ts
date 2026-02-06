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
} from '../prompts';

describe('SYSTEM_PROMPT', () => {
  it('should be defined', () => {
    expect(SYSTEM_PROMPT).toBeTruthy();
    expect(typeof SYSTEM_PROMPT).toBe('string');
  });

  it('should contain VDOM information', () => {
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
