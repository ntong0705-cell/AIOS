/**
 * AIOS Text Component Tests
 * Tests for the Text component rendering.
 */

import React from 'react';
import { render } from 'ink-testing-library';
import { TextComponent } from '../text';
import type { IText } from '../../protocol/core';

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
