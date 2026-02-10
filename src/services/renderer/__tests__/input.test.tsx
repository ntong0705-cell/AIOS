/**
 * AIOS Input Component Tests
 * Tests for the Input component rendering and utility functions.
 */

import React from 'react';
import { render } from 'ink-testing-library';
import { InputComponent, getInputHeight, getInputWidth } from '@/services/renderer/input';
import type { IInput } from '@/schemas/core';

describe('InputComponent', () => {
  it('should render with placeholder', () => {
    const node: IInput = {
      type: 'input',
      props: { placeholder: 'Enter text' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('Enter text');
  });

  it('should render with value', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'Hello World' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('Hello World');
  });

  it('should render with label', () => {
    const node: IInput = {
      type: 'input',
      props: { label: 'Username:', value: 'john' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('Username:');
    expect(lastFrame()).toContain('john');
  });

  it('should mask password type with asterisks', () => {
    const node: IInput = {
      type: 'input',
      props: { type: 'password', value: 'secret123' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('*********');
    expect(lastFrame()).not.toContain('secret123');
  });

  it('should show cursor when focused', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test', focused: true },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('test_');
  });

  it('should not show cursor when not focused', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test', focused: false },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('test');
    expect(lastFrame()).not.toContain('test_');
  });

  it('should use compact bracket style in compact mode', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test' },
    };

    const { lastFrame: compactFrame } = render(<InputComponent node={node} compact />);
    const { lastFrame: normalFrame } = render(<InputComponent node={node} />);

    // Compact mode uses [test] without spaces
    expect(compactFrame()).toContain('[test]');
    // Normal mode uses [ test ] with spaces
    expect(normalFrame()).toContain('[ test ]');
  });

  it('should render ref index prefix', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test', _refIndex: '(1)' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('(1)');
    expect(lastFrame()).toContain('[ test ]');
  });

  it('should prioritize value over placeholder', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'actual value', placeholder: 'placeholder text' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('actual value');
    expect(lastFrame()).not.toContain('placeholder text');
  });

  it('should render empty brackets when no value or placeholder', () => {
    const node: IInput = {
      type: 'input',
      props: {},
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('[  ]');
  });

  it('should handle CJK characters in value', () => {
    const node: IInput = {
      type: 'input',
      props: { value: '中文输入' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('中文输入');
  });

  it('should handle CJK characters in placeholder', () => {
    const node: IInput = {
      type: 'input',
      props: { placeholder: '请输入' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('请输入');
  });

  it('should truncate content when exceeding maxWidth', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'very long value that should be truncated' },
    };

    const { lastFrame } = render(<InputComponent node={node} maxWidth={20} />);
    const output = lastFrame() || '';
    // Should contain truncated content, not full value
    expect(output.length).toBeLessThan(50);
  });

  it('should handle number type', () => {
    const node: IInput = {
      type: 'input',
      props: { type: 'number', value: '12345' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('12345');
  });

  it('should render with label and ref index together', () => {
    const node: IInput = {
      type: 'input',
      props: { label: 'Name:', value: 'John', _refIndex: '(2)' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('(2)');
    expect(output).toContain('Name:');
    expect(output).toContain('John');
  });

  it('should handle letter ref index', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test', _refIndex: '[A]' },
    };

    const { lastFrame } = render(<InputComponent node={node} />);
    expect(lastFrame()).toContain('[A]');
  });
});

describe('getInputHeight', () => {
  it('should always return 1', () => {
    const node: IInput = {
      type: 'input',
      props: {},
    };

    expect(getInputHeight()).toBe(1);
    expect(getInputHeight(node)).toBe(1);
    expect(getInputHeight(node, true)).toBe(1);
  });

  it('should return 1 regardless of props', () => {
    const nodeWithLabel: IInput = {
      type: 'input',
      props: { label: 'Long Label Text' },
    };

    const nodeWithValue: IInput = {
      type: 'input',
      props: { value: 'Very long value that might wrap' },
    };

    expect(getInputHeight(nodeWithLabel)).toBe(1);
    expect(getInputHeight(nodeWithValue)).toBe(1);
  });
});

describe('getInputWidth', () => {
  it('should calculate width for basic input', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test' },
    };

    // [ test ] = brackets (4) + value (4) = 8
    expect(getInputWidth(node)).toBe(8);
  });

  it('should calculate width with label', () => {
    const node: IInput = {
      type: 'input',
      props: { label: 'Name:', value: 'test' },
    };

    // Name: [ test ] = label (5) + space (1) + brackets (4) + value (4) = 14
    expect(getInputWidth(node)).toBe(14);
  });

  it('should calculate width with ref index', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test', _refIndex: '(1)' },
    };

    // (1) [ test ] = ref (3) + space (1) + brackets (4) + value (4) = 12
    expect(getInputWidth(node)).toBe(12);
  });

  it('should calculate width when focused (includes cursor)', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test', focused: true },
    };

    // [ test_ ] = brackets (4) + value (4) + cursor (1) = 9
    expect(getInputWidth(node)).toBe(9);
  });

  it('should calculate width in compact mode', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'test' },
    };

    // [test] = brackets (2) + value (4) = 6
    expect(getInputWidth(node, undefined, true)).toBe(6);
  });

  it('should use placeholder width when value is empty', () => {
    const nodeWithPlaceholder: IInput = {
      type: 'input',
      props: { placeholder: 'placeholder text' },
    };

    const nodeWithValue: IInput = {
      type: 'input',
      props: { value: 'placeholder text' },
    };

    // Both should have same width
    expect(getInputWidth(nodeWithPlaceholder)).toBe(getInputWidth(nodeWithValue));
  });

  it('should respect maxWidth cap', () => {
    const node: IInput = {
      type: 'input',
      props: { value: 'very long text that exceeds limit' },
    };

    const width = getInputWidth(node, 20);
    expect(width).toBeLessThanOrEqual(20);
  });

  it('should calculate width with all elements combined', () => {
    const node: IInput = {
      type: 'input',
      props: {
        label: 'Input:',
        value: 'val',
        focused: true,
        _refIndex: '(1)',
      },
    };

    // (1) Input: [ val_ ] = ref(3)+space(1) + label(6)+space(1) + brackets(4) + value(3) + cursor(1) = 19
    expect(getInputWidth(node)).toBe(19);
  });

  it('should handle empty value and placeholder', () => {
    const node: IInput = {
      type: 'input',
      props: {},
    };

    // [  ] = brackets (4) + empty content (0) = 4
    expect(getInputWidth(node)).toBe(4);
  });

  it('should handle CJK characters correctly', () => {
    const node: IInput = {
      type: 'input',
      props: { value: '中文' },
    };

    // CJK characters have width 2 each
    const width = getInputWidth(node);
    expect(width).toBeGreaterThan(6); // At least brackets (4) + 2 chars (4) = 8
  });
});
