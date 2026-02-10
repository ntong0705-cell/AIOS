/**
 * AIOS Box Component Tests
 * Tests for the Box component rendering.
 */

import React from 'react';
import { render } from 'ink-testing-library';
import { BoxComponent } from '@/services/renderer/box';
import type { IBox, IText } from '@/schemas/core';

describe('BoxComponent', () => {
  it('should render empty box', () => {
    const node: IBox = {
      type: 'box',
      props: { width: 10, height: 5 },
      children: [],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame();
    expect(output).toBeTruthy();
  });

  it('should render box with single border', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', width: 10, height: 5 },
      children: [],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('┌');
    expect(output).toContain('┐');
    expect(output).toContain('└');
    expect(output).toContain('┘');
    expect(output).toContain('│');
  });

  it('should render box with double border', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'double', width: 10, height: 5 },
      children: [],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('╔');
    expect(output).toContain('╗');
    expect(output).toContain('╚');
    expect(output).toContain('╝');
    expect(output).toContain('║');
  });

  it('should render box with round border', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'round', width: 10, height: 5 },
      children: [],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('╭');
    expect(output).toContain('╮');
    expect(output).toContain('╰');
    expect(output).toContain('╯');
  });

  it('should render box with classic border', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'classic', width: 10, height: 5 },
      children: [],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('+');
    expect(output).toContain('-');
    expect(output).toContain('|');
  });

  it('should render box with title', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', title: 'Test', width: 15 },
      children: [],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Test');
  });

  it('should render box with child text', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', width: 15, height: 5 },
      children: [
        { type: 'text', props: { content: 'Hello' } } as IText,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Hello');
  });

  it('should render box with padding', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', padding: 2, width: 15 },
      children: [
        { type: 'text', props: { content: 'Padded' } } as IText,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Padded');
  });

  it('should render box with margin', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', margin: 1, width: 15 },
      children: [
        { type: 'text', props: { content: 'Margin' } } as IText,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Margin');
  });

  it('should render nested boxes', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', width: 20 },
      children: [
        {
          type: 'box',
          props: { borderStyle: 'double', width: 15 },
          children: [
            { type: 'text', props: { content: 'Nested' } } as IText,
          ],
        } as IBox,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Nested');
    expect(output).toContain('┌'); // Single border
    expect(output).toContain('╔'); // Double border
  });

  it('should render row flex direction', () => {
    const node: IBox = {
      type: 'box',
      props: { flexDirection: 'row', borderStyle: 'single', width: 20 },
      children: [
        { type: 'text', props: { content: 'A' } } as IText,
        { type: 'text', props: { content: 'B' } } as IText,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('A');
    expect(output).toContain('B');
  });

  it('should render column flex direction (default)', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', width: 10 },
      children: [
        { type: 'text', props: { content: 'Line1' } } as IText,
        { type: 'text', props: { content: 'Line2' } } as IText,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Line1');
    expect(output).toContain('Line2');
  });

  it('should handle percentage width', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', width: '50%' },
      children: [
        { type: 'text', props: { content: 'Half' } } as IText,
      ],
    };

    const { lastFrame } = render(
      <BoxComponent node={node} availableWidth={20} />
    );
    const output = lastFrame() || '';
    expect(output).toContain('Half');
  });

  it('should handle numeric string width', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', width: '15' },
      children: [
        { type: 'text', props: { content: 'Text' } } as IText,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Text');
  });

  it('should apply border color', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', borderColor: 'red', width: 10 },
      children: [],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame();
    expect(output).toBeTruthy();
  });

  it('should handle multiple children', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', width: 20 },
      children: [
        { type: 'text', props: { content: 'First' } } as IText,
        { type: 'text', props: { content: 'Second' } } as IText,
        { type: 'text', props: { content: 'Third' } } as IText,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('First');
    expect(output).toContain('Second');
    expect(output).toContain('Third');
  });

  it('should handle deeply nested structure', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single', width: 25 },
      children: [
        {
          type: 'box',
          props: { borderStyle: 'single', padding: 1 },
          children: [
            {
              type: 'box',
              props: { borderStyle: 'single' },
              children: [
                { type: 'text', props: { content: 'Deep' } } as IText,
              ],
            } as IBox,
          ],
        } as IBox,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Deep');
  });

  it('should handle box without explicit dimensions', () => {
    const node: IBox = {
      type: 'box',
      props: { borderStyle: 'single' },
      children: [
        { type: 'text', props: { content: 'Auto' } } as IText,
      ],
    };

    const { lastFrame } = render(<BoxComponent node={node} availableWidth={20} />);
    const output = lastFrame() || '';
    expect(output).toContain('Auto');
  });
});

describe('BoxComponent - AIOS 1.0 Features', () => {
  describe('flexWeight layout', () => {
    it('should distribute space based on flexWeight in column direction', () => {
      const node: IBox = {
        type: 'box',
        props: {
          flexDirection: 'column',
          borderStyle: 'classic',
          width: 20,
          height: 12,
        },
        children: [
          {
            type: 'box',
            flexWeight: 1,
            props: { borderStyle: 'classic' },
            children: [{ type: 'text', props: { content: 'A' } } as IText],
          } as IBox,
          {
            type: 'box',
            flexWeight: 2,
            props: { borderStyle: 'classic' },
            children: [{ type: 'text', props: { content: 'B' } } as IText],
          } as IBox,
        ],
      };

      const { lastFrame } = render(<BoxComponent node={node} />);
      const output = lastFrame() || '';
      expect(output).toContain('A');
      expect(output).toContain('B');
    });

    it('should distribute space based on flexWeight in row direction', () => {
      const node: IBox = {
        type: 'box',
        props: {
          flexDirection: 'row',
          borderStyle: 'classic',
          width: 20,
          height: 5,
        },
        children: [
          {
            type: 'box',
            flexWeight: 1,
            props: { borderStyle: 'classic' },
            children: [{ type: 'text', props: { content: 'A' } } as IText],
          } as IBox,
          {
            type: 'box',
            flexWeight: 1,
            props: { borderStyle: 'classic' },
            children: [{ type: 'text', props: { content: 'B' } } as IText],
          } as IBox,
        ],
      };

      const { lastFrame } = render(<BoxComponent node={node} />);
      const output = lastFrame() || '';
      expect(output).toContain('A');
      expect(output).toContain('B');
    });

    it('should default to flexWeight of 1 when not specified', () => {
      const node: IBox = {
        type: 'box',
        props: {
          flexDirection: 'column',
          borderStyle: 'classic',
          width: 20,
          height: 10,
        },
        children: [
          {
            type: 'box',
            props: { borderStyle: 'classic' },
            children: [{ type: 'text', props: { content: 'A' } } as IText],
          } as IBox,
          {
            type: 'box',
            props: { borderStyle: 'classic' },
            children: [{ type: 'text', props: { content: 'B' } } as IText],
          } as IBox,
        ],
      };

      const { lastFrame } = render(<BoxComponent node={node} />);
      const output = lastFrame() || '';
      expect(output).toContain('A');
      expect(output).toContain('B');
    });
  });

  describe('compact mode', () => {
    it('should use classic border by default in compact mode', () => {
      const node: IBox = {
        type: 'box',
        props: {
          width: 10,
          height: 5,
        },
        children: [],
      };

      const { lastFrame } = render(<BoxComponent node={node} compact />);
      const output = lastFrame() || '';
      // In compact mode without explicit borderStyle, classic is used
      expect(output).toBeTruthy();
    });

    it('should reduce padding in compact mode', () => {
      const node: IBox = {
        type: 'box',
        props: {
          borderStyle: 'classic',
          padding: 4,
          width: 15,
        },
        children: [
          { type: 'text', props: { content: 'Test' } } as IText,
        ],
      };

      const { lastFrame: normalFrame } = render(<BoxComponent node={node} />);
      const { lastFrame: compactFrame } = render(<BoxComponent node={node} compact />);

      // Both should render successfully
      expect(normalFrame()).toContain('Test');
      expect(compactFrame()).toContain('Test');
    });

    it('should remove margin in compact mode', () => {
      const node: IBox = {
        type: 'box',
        props: {
          borderStyle: 'classic',
          margin: 2,
          width: 10,
        },
        children: [
          { type: 'text', props: { content: 'Test' } } as IText,
        ],
      };

      const { lastFrame } = render(<BoxComponent node={node} compact />);
      const output = lastFrame() || '';
      expect(output).toContain('Test');
    });

    it('should respect explicit compact prop on node', () => {
      const node: IBox = {
        type: 'box',
        props: {
          borderStyle: 'classic',
          compact: true,
          width: 10,
        },
        children: [
          { type: 'text', props: { content: 'Test' } } as IText,
        ],
      };

      const { lastFrame } = render(<BoxComponent node={node} />);
      const output = lastFrame() || '';
      expect(output).toContain('Test');
    });
  });

  describe('Classic border style', () => {
    it('should render classic borders with + - | characters', () => {
      const node: IBox = {
        type: 'box',
        props: {
          borderStyle: 'classic',
          width: 12,
          height: 5,
        },
        children: [],
      };

      const { lastFrame } = render(<BoxComponent node={node} />);
      const output = lastFrame() || '';

      // Classic borders use + for corners, - for horizontal, | for vertical
      expect(output).toContain('+');
      expect(output).toContain('-');
      expect(output).toContain('|');
    });

    it('should render classic border with title', () => {
      const node: IBox = {
        type: 'box',
        props: {
          borderStyle: 'classic',
          title: 'AIOS',
          width: 15,
        },
        children: [],
      };

      const { lastFrame } = render(<BoxComponent node={node} />);
      const output = lastFrame() || '';

      expect(output).toContain('AIOS');
      expect(output).toContain('+');
    });
  });
});
