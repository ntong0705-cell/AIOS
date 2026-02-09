/**
 * AIOS List Component
 * Renders list/menu components with selection and column support.
 */

import React from 'react';
import { Text } from 'ink';
import stringWidth from 'string-width';
import type { IList } from '../protocol/core';

interface ListComponentProps {
  node: IList;
  maxWidth?: number;
  compact?: boolean;
}

export function ListComponent({ node, maxWidth, compact }: ListComponentProps) {
  const { items, selectedIndex, title, columns, _refIndex } = node.props;

  if (items.length === 0) {
    return null;
  }

  const effectiveColumns = columns || 1;
  const lines: string[] = [];

  // Add title if present
  let titleLine = '';
  if (_refIndex) {
    titleLine += `${_refIndex} `;
  }
  if (title) {
    titleLine += title;
    lines.push(titleLine);
    if (!compact) {
      lines.push(''); // Blank line after title in non-compact mode
    }
  }

  // Render items
  if (effectiveColumns === 2) {
    // Two-column layout
    const rows = Math.ceil(items.length / 2);
    for (let row = 0; row < rows; row++) {
      const leftIndex = row * 2;
      const rightIndex = row * 2 + 1;

      const leftItem = items[leftIndex];
      const rightItem = items[rightIndex];

      const leftPrefix = leftIndex === selectedIndex ? '> ' : '  ';
      const leftText = leftPrefix + leftItem.label;

      let line = leftText;
      if (rightItem) {
        const rightPrefix = rightIndex === selectedIndex ? '> ' : '  ';
        const rightText = rightPrefix + rightItem.label;
        // Pad left column to align
        const leftWidth = Math.max(...items.filter((_, i) => i % 2 === 0).map(item => item.label.length)) + 2;
        line = leftText.padEnd(leftWidth, ' ') + rightText;
      }

      if (maxWidth !== undefined && line.length > maxWidth) {
        line = line.slice(0, maxWidth - 1) + '…';
      }

      lines.push(line);
    }
  } else {
    // Single column layout
    for (let i = 0; i < items.length; i++) {
      const prefix = i === selectedIndex ? '> ' : '  ';
      let line = prefix + items[i].label;

      if (maxWidth !== undefined && line.length > maxWidth) {
        line = line.slice(0, maxWidth - 1) + '…';
      }

      lines.push(line);
    }
  }

  return (
    <Text>
      {lines.join('\n')}
    </Text>
  );
}

export function getListHeight(node: IList, compact?: boolean): number {
  const { items, title, columns } = node.props;

  if (items.length === 0) {
    return 0;
  }

  let height = 0;

  // Title
  if (title) {
    height += 1;
    if (!compact) {
      height += 1; // Blank line
    }
  }

  // Items
  if (columns === 2) {
    height += Math.ceil(items.length / 2);
  } else {
    height += items.length;
  }

  return height;
}

export function getListWidth(node: IList): number {
  const { items, title, columns, _refIndex } = node.props;

  if (items.length === 0) {
    const titleWidth = title ? stringWidth(title) : 0;
    return titleWidth + (_refIndex ? _refIndex.length + 1 : 0);
  }

  // Ref index affects width calculation
  const refPrefix = _refIndex ? _refIndex.length + 1 : 0;

  let width = 0;

  if (columns === 2) {
    const leftItems = items.filter((_, i) => i % 2 === 0);
    const rightItems = items.filter((_, i) => i % 2 === 1);

    const leftWidth = Math.max(...leftItems.map(item => stringWidth(item.label))) + 2; // +2 for prefix
    const rightWidth = rightItems.length > 0
      ? Math.max(...rightItems.map(item => stringWidth(item.label))) + 2
      : 0;

    width = leftWidth + rightWidth + (rightItems.length > 0 ? 1 : 0);
  } else {
    width = Math.max(...items.map(item => stringWidth(item.label))) + 2; // +2 for prefix
  }

  // Add ref index to width calculation for items
  width += refPrefix;

  // Title might be wider
  if (title) {
    const titleWidth = refPrefix + stringWidth(title);
    width = Math.max(width, titleWidth);
  }

  return width;
}
