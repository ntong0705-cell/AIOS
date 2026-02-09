/**
 * AIOS Kernel Tools Tests
 * Tests for tool definitions and execution.
 */

import { describe, it, expect } from 'vitest';
import {
  TOOL_REGISTRY,
  ALL_TOOLS,
  updateUITool,
  sysOpTool,
  executeTool,
} from '../tools/registry';
import {
  createUpdateUIAction,
  createSysOpAction,
  createNavigateAction,
} from '../tools/action-builders';
import {
  createTextBox,
  createRow,
  createColumn,
  createErrorComponent,
  createSuccessComponent,
} from '../tools/vdom-helpers';
import {
  UpdateUIParamsSchema,
  SysOpParamsSchema,
} from '../tools/schemas';
import type { IBox, IText } from '../../protocol/core';

describe('Tool Registry', () => {
  it('should have UPDATE_UI tool', () => {
    expect(TOOL_REGISTRY.UPDATE_UI).toBeDefined();
    expect(updateUITool.name).toBe('UPDATE_UI');
  });

  it('should have EXEC_SYS tool', () => {
    expect(TOOL_REGISTRY.EXEC_SYS).toBeDefined();
    expect(sysOpTool.name).toBe('EXEC_SYS');
  });

  it('ALL_TOOLS should contain all tools', () => {
    expect(ALL_TOOLS).toHaveLength(3);
    expect(ALL_TOOLS.map(t => t.name)).toContain('UPDATE_UI');
    expect(ALL_TOOLS.map(t => t.name)).toContain('EXEC_SYS');
    expect(ALL_TOOLS.map(t => t.name)).toContain('NAVIGATE');
  });
});

describe('UpdateUIParamsSchema', () => {
  it('should validate valid VDOM', () => {
    const valid = {
      root: {
        type: 'box',
        props: { borderStyle: 'single' },
        children: [],
      },
    };

    const result = UpdateUIParamsSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('should reject invalid VDOM', () => {
    const invalid = {
      root: {
        type: 'invalid_type',
        props: {},
      },
    };

    const result = UpdateUIParamsSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('should require root property', () => {
    const result = UpdateUIParamsSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe('SysOpParamsSchema', () => {
  it('should validate read operation', () => {
    const valid = {
      path: '/sys/energy',
      method: 'read',
    };

    const result = SysOpParamsSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('should validate write operation with payload', () => {
    const valid = {
      path: '/sys/energy',
      method: 'write',
      payload: 80,
    };

    const result = SysOpParamsSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('should validate exec operation with payload', () => {
    const valid = {
      path: '/proc/mode',
      method: 'exec',
      payload: { cmd: 'switch', args: ['ROOT'] },
    };

    const result = SysOpParamsSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('should reject invalid method', () => {
    const invalid = {
      path: '/sys/energy',
      method: 'invalid_method',
    };

    const result = SysOpParamsSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('should require path property', () => {
    const result = SysOpParamsSchema.safeParse({ method: 'read' });
    expect(result.success).toBe(false);
  });

  it('should require method property', () => {
    const result = SysOpParamsSchema.safeParse({ path: '/sys/energy' });
    expect(result.success).toBe(false);
  });
});

describe('executeTool', () => {
  const mockSession = {
    id: 'test-session',
    mode: { type: 'BOOT' as const },
    metabolism: { energy: 100, heat: 0, load: 0 },
    ui: {
      root: { type: 'box' as const, props: {} },
      focusedId: 'root',
      theme: 'dark' as const,
      lastUpdated: Date.now(),
    },
    history: [],
    context: {},
    turnCount: 0,
  };

  it('should execute UPDATE_UI tool', async () => {
    const params = {
      root: {
        type: 'text',
        props: { content: 'Hello' },
      },
    };

    const result = await executeTool('UPDATE_UI', params, mockSession);
    expect(result.success).toBe(true);
    expect(result.action).toBeDefined();
    expect(result.action!.type).toBe('UPDATE_UI');
  });

  it('should execute EXEC_SYS read operation', async () => {
    const params = {
      path: '/sys/energy',
      method: 'read' as const,
    };

    const result = await executeTool('EXEC_SYS', params, mockSession);
    expect(result.success).toBe(true);
    expect(result.action).toBeDefined();
    expect(result.action!.type).toBe('EXEC_SYS');
  });

  it('should execute EXEC_SYS write operation', async () => {
    const params = {
      path: '/sys/energy',
      method: 'write' as const,
      payload: 80,
    };

    const result = await executeTool('EXEC_SYS', params, mockSession);
    expect(result.success).toBe(true);
  });

  it('should return error for unknown tool', async () => {
    const result = await executeTool('unknown_tool', {}, mockSession);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Unknown tool');
  });

  it('should return error for invalid parameters', async () => {
    const result = await executeTool('UPDATE_UI', { invalid: 'data' }, mockSession);
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });
});

describe('Action Builders', () => {
  describe('createUpdateUIAction', () => {
    it('should create UPDATE_UI action', () => {
      const root: IText = {
        type: 'text',
        props: { content: 'Test' },
      };

      const action = createUpdateUIAction(root);
      expect(action.type).toBe('UPDATE_UI');
      expect(action.payload.root).toBe(root);
    });
  });

  describe('createSysOpAction', () => {
    it('should create EXEC_SYS action', () => {
      const action = createSysOpAction('clear');
      expect(action.type).toBe('EXEC_SYS');
      expect(action.payload.command).toBe('clear');
    });

    it('should include args in payload', () => {
      const action = createSysOpAction('navigate', ['/home']);
      expect(action.payload.args).toEqual(['/home']);
    });
  });

  describe('createNavigateAction', () => {
    it('should create NAVIGATE action', () => {
      const action = createNavigateAction('/home');
      expect(action.type).toBe('NAVIGATE');
      expect(action.payload.path).toBe('/home');
    });
  });
});

describe('VDOM Helpers', () => {
  describe('createTextBox', () => {
    it('should create a text box with default props', () => {
      const box = createTextBox('Hello');
      expect(box.type).toBe('box');
      expect(box.props.borderStyle).toBe('single');
      expect(box.children).toHaveLength(1);
      expect((box.children![0] as IText).props.content).toBe('Hello');
    });

    it('should apply custom props', () => {
      const box = createTextBox('Hello', {
        borderStyle: 'double',
        title: 'Test',
      });
      expect(box.props.borderStyle).toBe('double');
      expect(box.props.title).toBe('Test');
    });
  });

  describe('createRow', () => {
    it('should create a row container', () => {
      const children: IText[] = [
        { type: 'text', props: { content: 'A' } },
        { type: 'text', props: { content: 'B' } },
      ];

      const row = createRow(children);
      expect(row.type).toBe('box');
      expect(row.props.flexDirection).toBe('row');
      expect(row.children).toHaveLength(2);
    });
  });

  describe('createColumn', () => {
    it('should create a column container', () => {
      const children: IText[] = [
        { type: 'text', props: { content: 'A' } },
        { type: 'text', props: { content: 'B' } },
      ];

      const col = createColumn(children);
      expect(col.type).toBe('box');
      expect(col.props.flexDirection).toBe('column');
      expect(col.children).toHaveLength(2);
    });
  });

  describe('createErrorComponent', () => {
    it('should create error box with red border', () => {
      const error = createErrorComponent('Error message');
      expect(error.type).toBe('box');
      expect(error.props.borderColor).toBe('red');
      expect(error.children).toHaveLength(1);
      expect((error.children![0] as IText).props.content).toBe('Error: Error message');
      expect((error.children![0] as IText).props.color).toBe('red');
    });
  });

  describe('createSuccessComponent', () => {
    it('should create success box with green border', () => {
      const success = createSuccessComponent('Success message');
      expect(success.type).toBe('box');
      expect(success.props.borderColor).toBe('green');
      expect(success.children).toHaveLength(1);
      expect((success.children![0] as IText).props.content).toBe('Success message');
      expect((success.children![0] as IText).props.color).toBe('green');
    });
  });
});
