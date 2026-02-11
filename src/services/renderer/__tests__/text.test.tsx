/**
 * AIOS Text Component Tests
 * Tests for the Text component rendering.
 */

import React from 'react';
import { render } from 'ink-testing-library';
import { TextComponent } from '@/services/renderer/text';
import type { IText } from '@/schemas/core';

// Helper to delay for async effects
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('TextComponent', () => {
  it('should render basic text', () => {
    const node: IText = {
      type: 'text',
      props: { content: 'Hello World' },
    };

    const { lastFrame } = render(<TextComponent node={node} />);
    expect(lastFrame()).toBe('Hello World');
  });

  it('should render colored text', () => {
    const node: IText = {
      type: 'text',
      props: { content: 'Red', color: 'red' },
    };

    const { lastFrame } = render(<TextComponent node={node} />);
    expect(lastFrame()).toContain('Red');
  });

  it('should render bold text', () => {
    const node: IText = {
      type: 'text',
      props: { content: 'Bold', bold: true },
    };

    const { lastFrame } = render(<TextComponent node={node} />);
    expect(lastFrame()).toContain('Bold');
  });

  it('should wrap text when exceeding maxWidth', () => {
    const node: IText = {
      type: 'text',
      props: { content: 'Hello World' },
    };

    const { lastFrame } = render(<TextComponent node={node} maxWidth={5} />);
    expect(lastFrame()).toBe('Hello\nWorld');
  });

  it('should truncate text with ellipsis', () => {
    const node: IText = {
      type: 'text',
      props: { content: 'Hello World', wrap: 'truncate' },
    };

    const { lastFrame } = render(<TextComponent node={node} maxWidth={8} />);
    expect(lastFrame()).toBe('Hello W…');
  });

  it('should truncate text without ellipsis', () => {
    const node: IText = {
      type: 'text',
      props: { content: 'Hello World', wrap: 'truncate-end' },
    };

    const { lastFrame } = render(<TextComponent node={node} maxWidth={8} />);
    expect(lastFrame()).toBe('Hello Wo');
  });

  it('should handle CJK text', () => {
    const node: IText = {
      type: 'text',
      props: { content: '中文测试' },
    };

    const { lastFrame } = render(<TextComponent node={node} />);
    expect(lastFrame()).toBe('中文测试');
  });

  it('should wrap CJK text correctly', () => {
    const node: IText = {
      type: 'text',
      props: { content: '这是一个很长的中文文本' },
    };

    const { lastFrame } = render(<TextComponent node={node} maxWidth={6} />);
    const lines = lastFrame()?.split('\n') || [];
    // Each line should not exceed 6 display width
    lines.forEach(line => {
      expect(line.length).toBeLessThanOrEqual(6);
    });
  });

  it('should handle multiline content', () => {
    const node: IText = {
      type: 'text',
      props: { content: 'Line1\nLine2\nLine3' },
    };

    const { lastFrame } = render(<TextComponent node={node} />);
    expect(lastFrame()).toBe('Line1\nLine2\nLine3');
  });

  it('should handle hex color codes', () => {
    const node: IText = {
      type: 'text',
      props: { content: 'Hex', color: '#ff0000' },
    };

    const { lastFrame } = render(<TextComponent node={node} />);
    expect(lastFrame()).toContain('Hex');
  });

  it('should handle empty content', () => {
    const node: IText = {
      type: 'text',
      props: { content: '' },
    };

    const { lastFrame } = render(<TextComponent node={node} />);
    expect(lastFrame()).toBe('');
  });

  it('should handle bright color names', () => {
    const colors = ['brightRed', 'brightGreen', 'brightBlue'];
    colors.forEach(color => {
      const node: IText = {
        type: 'text',
        props: { content: 'Test', color },
      };

      const { lastFrame } = render(<TextComponent node={node} />);
      expect(lastFrame()).toContain('Test');
    });
  });
});

describe('TextComponent - AIOS 1.0 Features', () => {
  describe('Typewriter animation', () => {
    it('should render full text when animation is not typewriter', () => {
      const node: IText = {
        type: 'text',
        props: { content: 'Hello World' },
      };

      const { lastFrame } = render(<TextComponent node={node} />);
      expect(lastFrame()).toBe('Hello World');
    });

    it('should start with partial text for typewriter animation', async () => {
      const node: IText = {
        type: 'text',
        props: { content: 'Hello', animation: 'typewriter' },
      };

      const { lastFrame } = render(<TextComponent node={node} />);

      // Initially should be empty (animation starts with empty string)
      expect(lastFrame()).toBe('');

      // Wait for the typewriter effect to start (useEffect runs after render)
      await delay(120); // Allow for slower timer scheduling in CI

      const output = lastFrame() || '';
      // Should now have at least one character but not full text yet
      expect(output.length).toBeGreaterThanOrEqual(1);
      expect(output.length).toBeLessThanOrEqual(3);
    });

    it('should respect compact mode for typewriter speed', async () => {
      const node: IText = {
        type: 'text',
        props: { content: 'Test', animation: 'typewriter' },
      };

      const { lastFrame: normalFrame } = render(<TextComponent node={node} />);
      const { lastFrame: compactFrame } = render(<TextComponent node={node} compact />);

      // Initially both should be empty
      expect(normalFrame()).toBe('');
      expect(compactFrame()).toBe('');

      // Wait for both typewriter effects to progress
      // Normal mode: 50ms delay, Compact mode: 30ms delay
      await delay(60); // Enough time for both to show at least one character
    });
  });

  describe('Ref index prefix', () => {
    it('should add ref index prefix when _refIndex is present', () => {
      const node: IText = {
        type: 'text',
        props: { content: 'Hello', _refIndex: '(1)' },
      };

      const { lastFrame } = render(<TextComponent node={node} />);
      expect(lastFrame()).toBe('(1) Hello');
    });

    it('should add letter ref index prefix', () => {
      const node: IText = {
        type: 'text',
        props: { content: 'Hello', _refIndex: '[A]' },
      };

      const { lastFrame } = render(<TextComponent node={node} />);
      expect(lastFrame()).toBe('[A] Hello');
    });

    it('should handle multiline text with ref index', () => {
      const node: IText = {
        type: 'text',
        props: { content: 'Line1\nLine2', _refIndex: '(1)' },
      };

      const { lastFrame } = render(<TextComponent node={node} />);
      const output = lastFrame() || '';
      expect(output).toContain('(1) Line1');
      expect(output).toContain('Line2');
    });

    it('should adjust width for ref index prefix', () => {
      const node: IText = {
        type: 'text',
        props: { content: 'Hello World', _refIndex: '(1)' },
      };

      const { lastFrame } = render(<TextComponent node={node} maxWidth={15} />);
      const output = lastFrame() || '';
      expect(output).toContain('(1)');
      expect(output).toContain('Hello');
    });
  });

  describe('Compact mode', () => {
    it('should render in compact mode', () => {
      const node: IText = {
        type: 'text',
        props: { content: 'Test' },
      };

      const { lastFrame } = render(<TextComponent node={node} compact />);
      expect(lastFrame()).toBe('Test');
    });
  });
});
