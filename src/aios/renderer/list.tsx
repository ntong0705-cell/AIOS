/**
 * AIOS List Component
 * Renders a selectable list with title and highlighted selection using Ink.
 *
 * AIOS 1.0 Features:
 * - Compact mode for minimal spacing
 * - Auto-indexing support with ref indices
 * - Two-column mode support
 */

import React from 'react';
import { Box, Text } from 'ink';
import type { IList } from '../protocol/core';
import { getStringWidth, cropString } from './utils';

export interface ListComponentProps {
  node: IList;
  maxWidth?: number;
  compact?: boolean;
}

/**
 * List component for rendering IList nodes.
 * Displays a title (if provided) and a list of selectable items.
 * The selected item is highlighted with a '>' prefix and cyan color.
 */
export function ListComponent({ node, maxWidth, compact }: ListComponentProps): React.ReactElement {
  const {
    items,
    selectedIndex = -1,
    title,
    columns = 1,
    _refIndex, // Auto-generated ref index from RefIndexer
  } = node.props;

  // Calculate effective max width
  const effectiveWidth = maxWidth ?? (compact ? 30 : 80);

  // Adjust for ref index prefix
  const refPrefixWidth = _refIndex ? getStringWidth(_refIndex) + 1 : 0;
  const itemWidth = Math.max(0, effectiveWidth - refPrefixWidth);

  // Render title if present (with ref index prefix if applicable)
  const titleElement = title ? (
    <Text bold underline>
      {_refIndex ? `${_refIndex} ${title}` : title}
    </Text>
  ) : null;

  // Calculate items per column for two-column mode
  const itemsPerColumn = columns === 2 ? Math.ceil(items.length / 2) : items.length;

  // Render list items
  const renderItem = (item: typeof items[0], index: number): React.ReactElement => {
    const isSelected = index === selectedIndex;
    const prefix = isSelected ? '> ' : '  ';
    const displayLabel = item.label;

    // Truncate label if it exceeds available width (accounting for prefix)
    const availableWidth = Math.max(0, itemWidth - 2);
    let truncatedLabel = displayLabel;
    if (getStringWidth(displayLabel) > availableWidth) {
      truncatedLabel = cropString(displayLabel, availableWidth - 1) + '…';
    }

    return (
      <Text key={item.id} color={isSelected ? 'cyan' : undefined} bold={isSelected}>
        {prefix + truncatedLabel}
      </Text>
    );
  };

  // Render items based on column mode
  const renderItems = (): React.ReactElement => {
    if (columns === 2) {
      // Two-column layout
      const leftColumn = items.slice(0, itemsPerColumn);
      const rightColumn = items.slice(itemsPerColumn);

      return (
        <Box flexDirection="row" gap={compact ? 0 : 1}>
          <Box flexDirection="column" gap={0}>
            {leftColumn.map((item, i) => renderItem(item, i))}
          </Box>
          <Box flexDirection="column" gap={0}>
            {rightColumn.map((item, i) => renderItem(item, itemsPerColumn + i))}
          </Box>
        </Box>
      );
    }

    // Single column layout
    return (
      <Box flexDirection="column" gap={0}>
        {items.map((item, index) => renderItem(item, index))}
      </Box>
    );
  };

  // In compact mode, reduce spacing
  const gap = compact ? 0 : 0;

  return (
    <Box flexDirection="column" gap={gap}>
      {titleElement}
      {titleElement && !compact && <Text>{''}</Text>}
      {renderItems()}
    </Box>
  );
}

/**
 * Get the height (number of lines) a list component will occupy.
 * Used for layout calculations.
 */
export function getListHeight(node: IList, compact?: boolean): number {
  const { items, title, columns = 1 } = node.props;

  // Calculate rows needed for items
  let itemRows: number;
  if (columns === 2) {
    itemRows = Math.ceil(items.length / 2);
  } else {
    itemRows = items.length;
  }

  let height = itemRows;
  if (title) {
    height += compact ? 1 : 2; // Title line + optional blank line
  }

  return height;
}

/**
 * Get the width a list component will occupy.
 * Returns the maximum width of all items including the selection prefix.
 */
export function getListWidth(node: IList): number {
  const { items, title, columns = 1, _refIndex } = node.props;
  let maxWidth = 0;

  // Account for title width
  if (title) {
    maxWidth = getStringWidth(title);
  }

  // Account for ref index prefix
  const refPrefixWidth = _refIndex ? getStringWidth(_refIndex) + 1 : 0;

  // Account for item widths (2 chars for prefix + label)
  if (columns === 2) {
    // For two columns, calculate max width per column
    const itemsPerColumn = Math.ceil(items.length / 2);
    const leftColumn = items.slice(0, itemsPerColumn);
    const rightColumn = items.slice(itemsPerColumn);

    const leftMax = leftColumn.reduce((max, item) =>
      Math.max(max, 2 + getStringWidth(item.label)), 0);
    const rightMax = rightColumn.reduce((max, item) =>
      Math.max(max, 2 + getStringWidth(item.label)), 0);

    maxWidth = Math.max(maxWidth, leftMax + rightMax + 1); // +1 for gap between columns
  } else {
    for (const item of items) {
      const itemWidth = 2 + getStringWidth(item.label);
      maxWidth = Math.max(maxWidth, itemWidth);
    }
  }

  return maxWidth + refPrefixWidth;
}
