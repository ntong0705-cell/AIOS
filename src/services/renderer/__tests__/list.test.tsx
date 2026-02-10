/**
 * AIOS List Component Tests
 * Tests for the List component rendering and utility functions.
 */

import React from 'react';
import { render } from 'ink-testing-library';
import { ListComponent, getListHeight, getListWidth } from '@/services/renderer/list';
import type { IList } from '@/schemas/core';

describe('ListComponent', () => {
  it('should render basic list', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'Item 1' },
          { id: '2', label: 'Item 2' },
          { id: '3', label: 'Item 3' },
        ],
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    const output = lastFrame() || '';
    expect(output).toContain('Item 1');
    expect(output).toContain('Item 2');
    expect(output).toContain('Item 3');
  });

  it('should render list with title', () => {
    const node: IList = {
      type: 'list',
      props: {
        title: 'Menu',
        items: [
          { id: '1', label: 'Option 1' },
          { id: '2', label: 'Option 2' },
        ],
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    expect(lastFrame()).toContain('Menu');
    expect(lastFrame()).toContain('Option 1');
    expect(lastFrame()).toContain('Option 2');
  });

  it('should highlight selected item with > prefix', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'First' },
          { id: '2', label: 'Second' },
          { id: '3', label: 'Third' },
        ],
        selectedIndex: 1,
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    const output = lastFrame() || '';
    const lines = output.split('\n');

    // First item should have no prefix
    expect(lines[0]).toContain('  First');
    // Second item (selected) should have > prefix
    expect(lines[1]).toContain('> Second');
    // Third item should have no prefix
    expect(lines[2]).toContain('  Third');
  });

  it('should render in two-column mode', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'A' },
          { id: '2', label: 'B' },
          { id: '3', label: 'C' },
          { id: '4', label: 'D' },
        ],
        columns: 2,
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    const output = lastFrame() || '';
    // In two-column mode, items should be arranged side by side
    expect(output).toContain('A');
    expect(output).toContain('B');
    expect(output).toContain('C');
    expect(output).toContain('D');
  });

  it('should truncate long labels', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'This is a very long label that should be truncated' },
        ],
      },
    };

    const { lastFrame } = render(<ListComponent node={node} maxWidth={20} />);
    const output = lastFrame() || '';
    // Should contain ellipsis for truncated text
    expect(output).toContain('…');
  });

  it('should render ref index prefix', () => {
    const node: IList = {
      type: 'list',
      props: {
        title: 'Menu',
        items: [
          { id: '1', label: 'Item 1' },
        ],
        _refIndex: '(1)',
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    expect(lastFrame()).toContain('(1)');
    expect(lastFrame()).toContain('Menu');
  });

  it('should handle empty list', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [],
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    expect(lastFrame()).toBe('');
  });

  it('should handle CJK characters in labels', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: '选项一' },
          { id: '2', label: '选项二' },
        ],
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    expect(lastFrame()).toContain('选项一');
    expect(lastFrame()).toContain('选项二');
  });

  it('should handle no selection (selectedIndex -1)', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'Item 1' },
          { id: '2', label: 'Item 2' },
        ],
        selectedIndex: -1,
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    const output = lastFrame() || '';
    // No item should have > prefix
    expect(output).not.toContain('> ');
    // All items should have space prefix
    expect(output).toContain('  Item 1');
    expect(output).toContain('  Item 2');
  });

  it('should handle compact mode', () => {
    const node: IList = {
      type: 'list',
      props: {
        title: 'Menu',
        items: [
          { id: '1', label: 'Item 1' },
          { id: '2', label: 'Item 2' },
        ],
      },
    };

    const { lastFrame: compactFrame } = render(<ListComponent node={node} compact />);
    const { lastFrame: normalFrame } = render(<ListComponent node={node} />);

    // Both should render successfully with content
    expect(compactFrame()).toContain('Item 1');
    expect(normalFrame()).toContain('Item 1');
  });

  it('should handle items with metadata', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'Item 1', metadata: { key: 'value' } },
          { id: '2', label: 'Item 2', metadata: { foo: 'bar' } },
        ],
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    expect(lastFrame()).toContain('Item 1');
    expect(lastFrame()).toContain('Item 2');
  });

  it('should handle letter ref index', () => {
    const node: IList = {
      type: 'list',
      props: {
        title: 'Menu',
        items: [{ id: '1', label: 'Item 1' }],
        _refIndex: '[A]',
      },
    };

    const { lastFrame } = render(<ListComponent node={node} />);
    expect(lastFrame()).toContain('[A]');
  });
});

describe('getListHeight', () => {
  it('should calculate height for basic list', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'Item 1' },
          { id: '2', label: 'Item 2' },
          { id: '3', label: 'Item 3' },
        ],
      },
    };

    expect(getListHeight(node)).toBe(3);
  });

  it('should include title in height calculation', () => {
    const node: IList = {
      type: 'list',
      props: {
        title: 'Menu',
        items: [
          { id: '1', label: 'Item 1' },
          { id: '2', label: 'Item 2' },
        ],
      },
    };

    // Title (1) + blank line (1) + items (2) = 4
    expect(getListHeight(node)).toBe(4);
  });

  it('should calculate height for two-column mode', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'A' },
          { id: '2', label: 'B' },
          { id: '3', label: 'C' },
          { id: '4', label: 'D' },
        ],
        columns: 2,
      },
    };

    // 4 items in 2 columns = 2 rows
    expect(getListHeight(node)).toBe(2);
  });

  it('should handle empty list', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [],
      },
    };

    expect(getListHeight(node)).toBe(0);
  });

  it('should handle title in compact mode', () => {
    const node: IList = {
      type: 'list',
      props: {
        title: 'Menu',
        items: [{ id: '1', label: 'Item 1' }],
      },
    };

    // In compact mode, title adds only 1 (no blank line)
    expect(getListHeight(node, true)).toBe(2);
  });

  it('should calculate height for odd number in two-column mode', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'A' },
          { id: '2', label: 'B' },
          { id: '3', label: 'C' },
        ],
        columns: 2,
      },
    };

    // 3 items in 2 columns = ceil(3/2) = 2 rows
    expect(getListHeight(node)).toBe(2);
  });
});

describe('getListWidth', () => {
  it('should calculate width based on longest item', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'A' },
          { id: '2', label: 'Longest Label' },
          { id: '3', label: 'B' },
        ],
      },
    };

    // 2 (prefix) + 13 (longest label) = 15
    expect(getListWidth(node)).toBe(15);
  });

  it('should include title width if longer than items', () => {
    const node: IList = {
      type: 'list',
      props: {
        title: 'Very Long Title Text',
        items: [
          { id: '1', label: 'Short' },
        ],
      },
    };

    // Title width (20) is longer than item width (2 + 5 = 7)
    expect(getListWidth(node)).toBe(20);
  });

  it('should include ref index in width calculation', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [{ id: '1', label: 'Item' }],
        _refIndex: '(1)',
      },
    };

    // ref prefix (3) + space (1) + prefix (2) + label (4) = 10
    expect(getListWidth(node)).toBe(10);
  });

  it('should calculate width for two-column mode', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'LeftItem' },
          { id: '2', label: 'RightItem' },
        ],
        columns: 2,
      },
    };

    // Left column max: 2 + 8 = 10
    // Right column max: 2 + 9 = 11
    // Total: 10 + 11 + 1 (gap) = 22
    expect(getListWidth(node)).toBe(22);
  });

  it('should handle empty list', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [],
      },
    };

    expect(getListWidth(node)).toBe(0);
  });

  it('should handle empty list with title', () => {
    const node: IList = {
      type: 'list',
      props: {
        title: 'Empty List',
        items: [],
      },
    };

    // Title width = 10
    expect(getListWidth(node)).toBe(10);
  });

  it('should handle CJK characters in width calculation', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: '中文' },
        ],
      },
    };

    // CJK chars have width 2: 2 (prefix) + 4 (label) = 6
    const width = getListWidth(node);
    expect(width).toBeGreaterThanOrEqual(6);
  });

  it('should calculate width for multiple items in two-column mode', () => {
    const node: IList = {
      type: 'list',
      props: {
        items: [
          { id: '1', label: 'A' },
          { id: '2', label: 'B' },
          { id: '3', label: 'LongItem' },
          { id: '4', label: 'D' },
        ],
        columns: 2,
      },
    };

    // Left column (A, LongItem): max = 2 + 8 = 10
    // Right column (B, D): max = 2 + 1 = 3
    // Total: 10 + 3 + 1 = 14
    expect(getListWidth(node)).toBe(14);
  });
});
