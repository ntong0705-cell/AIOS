/**
 * AIOS Renderer Integration Tests
 * Tests for the main renderer implementation.
 */

import React from 'react';
import {
  AIOSRenderer,
  createStandardRenderer,
  createMiniRenderer,
  createMinimalRenderer,
  createRenderer,
  STANDARD_TERMINAL,
  MINI_TERMINAL,
  MINIMAL_TERMINAL,
} from '@/services/renderer/renderer';
import type { IUIState, IBox, IText, ISession } from '@/schemas/core';

describe('AIOSRenderer', () => {
  let renderer: AIOSRenderer;

  beforeEach(() => {
    renderer = new AIOSRenderer();
  });

  describe('constructor', () => {
    it('should use MINIMAL_TERMINAL (30x20) dimensions by default for AIOS 1.0', () => {
      const dims = renderer.getDimensions();
      expect(dims.width).toBe(30);
      expect(dims.height).toBe(20);
    });

    it('should accept custom dimensions', () => {
      const custom = new AIOSRenderer({ width: 40, height: 10 });
      const dims = custom.getDimensions();
      expect(dims.width).toBe(40);
      expect(dims.height).toBe(10);
    });

    it('should enable compact mode by default', () => {
      const r = new AIOSRenderer();
      // Compact mode is internal, but we can verify dimensions
      expect(r.getDimensions()).toEqual({ width: 30, height: 20 });
    });
  });

  describe('getDimensions', () => {
    it('should return configured dimensions', () => {
      const dims = renderer.getDimensions();
      expect(dims).toEqual({ width: 30, height: 20 });
    });
  });

  describe('render', () => {
    it('should render a simple text node', () => {
      const state: IUIState = {
        root: {
          type: 'text',
          props: { content: 'Hello World' },
        } as IText,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('Hello World');
    });

    it('should render a box with border', () => {
      const state: IUIState = {
        root: {
          type: 'box',
          props: {
            borderStyle: 'single',
            width: 20,
            height: 5,
          },
          children: [
            {
              type: 'text',
              props: { content: 'Inside' },
            } as IText,
          ],
        } as IBox,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('┌');
      expect(output).toContain('┐');
      expect(output).toContain('└');
      expect(output).toContain('┘');
      expect(output).toContain('│');
    });

    it('should render box with classic border style', () => {
      const state: IUIState = {
        root: {
          type: 'box',
          props: {
            borderStyle: 'classic',
            width: 20,
            height: 5,
          },
          children: [
            {
              type: 'text',
              props: { content: 'Classic' },
            } as IText,
          ],
        } as IBox,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('+');
      expect(output).toContain('-');
      expect(output).toContain('|');
      expect(output).toContain('Classic');
    });

    it('should render box with title', () => {
      const state: IUIState = {
        root: {
          type: 'box',
          props: {
            borderStyle: 'single',
            title: 'My Box',
            width: 20,
          },
          children: [],
        } as IBox,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('My Box');
    });

    it('should render different border styles', () => {
      const styles = ['single', 'double', 'round', 'classic'] as const;
      const expectedChars = {
        single: '┌',
        double: '╔',
        round: '╭',
        classic: '+',
      };

      styles.forEach(style => {
        const state: IUIState = {
          root: {
            type: 'box',
            props: {
              borderStyle: style,
              width: 10,
            },
            children: [],
          } as IBox,
          lastUpdated: Date.now(),
        };

        const output = renderer.render(state);
        expect(output).toContain(expectedChars[style]);
      });
    });

    it('should render colored text', () => {
      const state: IUIState = {
        root: {
          type: 'text',
          props: {
            content: 'Red Text',
            color: 'red',
          },
        } as IText,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('Red Text');
      // ANSI color codes should be present
      expect(output).toContain('\u001b[');
    });

    it('should render bold text', () => {
      const state: IUIState = {
        root: {
          type: 'text',
          props: {
            content: 'Bold Text',
            bold: true,
          },
        } as IText,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('Bold Text');
    });

    it('should render nested boxes', () => {
      const state: IUIState = {
        root: {
          type: 'box',
          props: {
            borderStyle: 'single',
            width: 30,
            padding: 1,
          },
          children: [
            {
              type: 'box',
              props: {
                borderStyle: 'double',
                width: 20,
              },
              children: [
                {
                  type: 'text',
                  props: { content: 'Nested' },
                } as IText,
              ],
            } as IBox,
          ],
        } as IBox,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('┌'); // Outer single border
      expect(output).toContain('╔'); // Inner double border
      expect(output).toContain('Nested');
    });

    it('should handle CJK text correctly', () => {
      const state: IUIState = {
        root: {
          type: 'text',
          props: {
            content: '中文测试',
          },
        } as IText,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('中文测试');
    });

    it('should validate state with Zod schema', () => {
      const invalidState = {
        root: {
          type: 'invalid_type',
          props: {},
        },
        lastUpdated: Date.now(),
      } as unknown as IUIState;

      expect(() => renderer.render(invalidState)).toThrow();
    });

    it('should throw error for missing required fields', () => {
      const invalidState = {
        root: {
          type: 'text',
          props: {}, // missing content
        },
        lastUpdated: Date.now(),
      } as unknown as IUIState;

      expect(() => renderer.render(invalidState)).toThrow();
    });

    it('should be deterministic - same input produces same output', () => {
      const state: IUIState = {
        root: {
          type: 'box',
          props: {
            borderStyle: 'single',
            width: 20,
            height: 5,
          },
          children: [
            {
              type: 'text',
              props: { content: 'Test' },
            } as IText,
          ],
        } as IBox,
        lastUpdated: 1234567890,
      };

      const output1 = renderer.render(state);
      const output2 = renderer.render(state);
      expect(output1).toBe(output2);
    });

    it('should crop output to 30x20 dimensions', () => {
      const state: IUIState = {
        root: {
          type: 'box',
          props: {
            borderStyle: 'single',
            width: 100, // Larger than minimal terminal
            height: 30,
          },
          children: [
            {
              type: 'text',
              props: { content: 'A'.repeat(100) },
            } as IText,
          ],
        } as IBox,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      const lines = output.split('\n').filter(l => l.length > 0);
      // Output should be cropped to 30x20
      lines.forEach(line => {
        expect(line.length).toBeLessThanOrEqual(30);
      });
    });

    it('should apply glitch effect when heat is high', () => {
      const session: ISession = {
        id: 'test',
        mode: { type: 'ROOT', view: 'dashboard' },
        metabolism: {
          energy: 50,
          heat: 90, // High heat
          load: 30,
        },
        ui: {
          root: { type: 'box', props: {} },
          lastUpdated: Date.now(),
        },
        history: [],
        context: {},
        turnCount: 0,
      };

      const rendererWithSession = new AIOSRenderer({ session });

      const state: IUIState = {
        root: {
          type: 'text',
          props: { content: 'System Under Stress' },
        } as IText,
        lastUpdated: Date.now(),
      };

      const output = rendererWithSession.render(state);
      // Output should contain some part of the text and some glitch characters
      const hasOriginalPart = output.includes('System') || output.includes('Under') || output.includes('Stress');
      const hasGlitchChar = ['░', '▒', '▓', '█'].some(c => output.includes(c));
      
      expect(hasOriginalPart).toBe(true);
      expect(hasGlitchChar).toBe(true);
    });

    it('should apply glitch effect when energy is low', () => {
      const session: ISession = {
        id: 'test',
        mode: { type: 'ROOT', view: 'dashboard' },
        metabolism: {
          energy: 10, // Low energy
          heat: 50,
          load: 30,
        },
        ui: {
          root: { type: 'box', props: {} },
          lastUpdated: Date.now(),
        },
        history: [],
        context: {},
        turnCount: 0,
      };

      const rendererWithSession = new AIOSRenderer({ session });

      const state: IUIState = {
        root: {
          type: 'text',
          props: { content: 'Low Energy Warning' },
        } as IText,
        lastUpdated: Date.now(),
      };

      const output = rendererWithSession.render(state);
      // Output should contain some part of the text and some glitch characters
      const hasOriginalPart = output.includes('Low') || output.includes('Energy') || output.includes('Warning');
      const hasGlitchChar = ['░', '▒', '▓', '█'].some(c => output.includes(c));
      
      expect(hasOriginalPart).toBe(true);
      expect(hasGlitchChar).toBe(true);
    });
  });

  describe('withConfig', () => {
    it('should create new renderer with updated config', () => {
      const newRenderer = renderer.withConfig({ width: 40 });
      expect(newRenderer.getDimensions()).toEqual({ width: 40, height: 20 });
      // Original renderer unchanged
      expect(renderer.getDimensions()).toEqual({ width: 30, height: 20 });
    });
  });

  describe('setSession', () => {
    it('should set session for glitch effects', () => {
      const session: ISession = {
        id: 'test',
        mode: { type: 'ROOT', view: 'dashboard' },
        metabolism: {
          energy: 100,
          heat: 0,
          load: 0,
        },
        ui: {
          root: { type: 'box', props: {} },
          lastUpdated: Date.now(),
        },
        history: [],
        context: {},
        turnCount: 0,
      };

      renderer.setSession(session);
      // Session is set, renderer should work normally
      const state: IUIState = {
        root: {
          type: 'text',
          props: { content: 'Test' },
        } as IText,
        lastUpdated: Date.now(),
      };

      const output = renderer.render(state);
      expect(output).toContain('Test');
    });
  });
});

describe('Factory functions', () => {
  describe('createStandardRenderer', () => {
    it('should create 80x24 renderer', () => {
      const r = createStandardRenderer();
      expect(r.getDimensions()).toEqual({ width: 80, height: 24 });
    });
  });

  describe('createMiniRenderer', () => {
    it('should create 30x20 renderer', () => {
      const r = createMiniRenderer();
      expect(r.getDimensions()).toEqual({ width: 30, height: 20 });
    });
  });

  describe('createMinimalRenderer', () => {
    it('should create 30x20 renderer with compact mode', () => {
      const r = createMinimalRenderer();
      expect(r.getDimensions()).toEqual({ width: 30, height: 20 });
    });
  });

  describe('createRenderer', () => {
    it('should create renderer with custom dimensions', () => {
      const r = createRenderer(50, 15);
      expect(r.getDimensions()).toEqual({ width: 50, height: 15 });
    });
  });
});

describe('Integration: Complex UI Scenarios', () => {
  let renderer: AIOSRenderer;

  beforeEach(() => {
    renderer = createMinimalRenderer();
  });

  it('should render a simple dashboard layout in 30x20', () => {
    const state: IUIState = {
      root: {
        type: 'box',
        props: {
          borderStyle: 'classic',
          title: 'AIOS',
          width: 30,
          height: 20,
        },
        children: [
          {
            type: 'box',
            props: {
              borderStyle: 'classic',
              title: 'Status',
              height: 5,
            },
            children: [
              {
                type: 'text',
                props: { content: 'System: OK', color: 'green' },
              } as IText,
            ],
          } as IBox,
          {
            type: 'box',
            props: {
              borderStyle: 'classic',
              title: 'Info',
              height: 5,
            },
            children: [
              {
                type: 'text',
                props: { content: 'Memory: 64%' },
              } as IText,
            ],
          } as IBox,
        ],
      } as IBox,
      lastUpdated: Date.now(),
    };

    const output = renderer.render(state);
    expect(output).toContain('AIOS');
    expect(output).toContain('Status');
    expect(output).toContain('System: OK');
    expect(output).toContain('Info');
    expect(output).toContain('Memory: 64%');
  });

  it('should render text with different wrap modes', () => {
    const longText = 'This is a very long text that needs wrapping';

    const state: IUIState = {
      root: {
        type: 'box',
        props: {
          borderStyle: 'classic',
          width: 20,
        },
        children: [
          {
            type: 'text',
            props: {
              content: longText,
              wrap: 'truncate',
            },
          } as IText,
        ],
      } as IBox,
      lastUpdated: Date.now(),
    };

    const output = renderer.render(state);
    expect(output).toContain('…');
  });

  it('should render flex row layout', () => {
    const state: IUIState = {
      root: {
        type: 'box',
        props: {
          flexDirection: 'row',
          borderStyle: 'classic',
          width: 28,
        },
        children: [
          {
            type: 'box',
            props: {
              borderStyle: 'classic',
              width: 12,
            },
            children: [
              { type: 'text', props: { content: 'Left' } } as IText,
            ],
          } as IBox,
          {
            type: 'box',
            props: {
              borderStyle: 'classic',
              width: 12,
            },
            children: [
              { type: 'text', props: { content: 'Right' } } as IText,
            ],
          } as IBox,
        ],
      } as IBox,
      lastUpdated: Date.now(),
    };

    const output = renderer.render(state);
    expect(output).toContain('Left');
    expect(output).toContain('Right');
  });

  it('should handle empty box', () => {
    const state: IUIState = {
      root: {
        type: 'box',
        props: {
          borderStyle: 'classic',
          width: 10,
          height: 5,
        },
        children: [],
      } as IBox,
      lastUpdated: Date.now(),
    };

    const output = renderer.render(state);
    expect(output).toContain('+');
    expect(output).toContain('-');
    expect(output).toContain('|');
  });

  it('should handle deeply nested structure', () => {
    const state: IUIState = {
      root: {
        type: 'box',
        props: { borderStyle: 'classic', width: 26 },
        children: [
          {
            type: 'box',
            props: { borderStyle: 'classic', padding: 1 },
            children: [
              {
                type: 'box',
                props: { borderStyle: 'classic' },
                children: [
                  {
                    type: 'text',
                    props: { content: 'Deep' },
                  } as IText,
                ],
              } as IBox,
            ],
          } as IBox,
        ],
      } as IBox,
      lastUpdated: Date.now(),
    };

    const output = renderer.render(state);
    expect(output).toContain('Deep');
  });
});

describe('AIOS 1.0 30x20 Constraints', () => {
  it('should enforce 30x20 output size', () => {
    const renderer = createMinimalRenderer();
    const state: IUIState = {
      root: {
        type: 'text',
        props: { content: 'Test' },
      } as IText,
      lastUpdated: Date.now(),
    };

    const output = renderer.render(state);
    const lines = output.split('\n');

    // Should have exactly 20 lines (plus possible empty line at end)
    expect(lines.length).toBeGreaterThanOrEqual(20);

    // Each line should be exactly 30 characters (padded)
    for (let i = 0; i < 20; i++) {
      expect(lines[i].length).toBe(30);
    }
  });

  it('should not overflow 30 character width', () => {
    const renderer = createMinimalRenderer();
    const state: IUIState = {
      root: {
        type: 'text',
        props: { content: 'A'.repeat(100) },
      } as IText,
      lastUpdated: Date.now(),
    };

    const output = renderer.render(state);
    const lines = output.split('\n');

    // First line should be cropped to 30 chars
    expect(lines[0].length).toBe(30);
  });
});
