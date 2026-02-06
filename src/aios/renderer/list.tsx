/**
 * AIOS List Component
 * Renders a selectable list with title and highlighted selection using Ink.
 */

import React from 'react';
import { Box, Text } from 'ink';
import type { IList } from '../protocol/core';

export interface ListComponentProps {
  node: IList;
  maxWidth?: number;
}

/**
 * List component for rendering IList nodes.
 * Displays a title (if provided) and a list of selectable items.
 * The selected item is highlighted with a '>' prefix and cyan color.
 */
export function ListComponent({ node, maxWidth }: ListComponentProps): React.ReactElement {
  const { items, selectedIndex = -1, title } = node.props;

  // Calculate effective max width
  const effectiveWidth = maxWidth ?? 80;

  // Render title if present
  const titleElement = title ? (
    <Text bold underline>
      {title}
    </Text>
  ) : null;

  // Render list items
  const itemElements = items.map((item, index) => {
    const isSelected = index === selectedIndex;
    const prefix = isSelected ? '> ' : '  ';
    const displayLabel = item.label;

    // Truncate label if it exceeds available width (accounting for prefix)
    const availableWidth = Math.max(0, effectiveWidth - 2);
    let truncatedLabel = displayLabel;
    if (displayLabel.length > availableWidth) {
      truncatedLabel = displayLabel.slice(0, availableWidth - 1) + '…';
    }

    return (
      <Text key={item.id} color={isSelected ? 'cyan' : undefined} bold={isSelected}>
        {prefix + truncatedLabel}
      </Text>
    );
  });

  return (
    <Box flexDirection="column" gap={0}>
      {titleElement}
      {titleElement && <Text>{''}</Text>}
      {itemElements}
    </Box>
  );
}

/**
 * Get the height (number of lines) a list component will occupy.
 * Used for layout calculations.
 */
export function getListHeight(node: IList): number {
  const { items, title } = node.props;
  let height = items.length;
  if (title) {
    height += 2; // Title line + blank line after title
  }
  return height;
}

/**
 * Get the width a list component will occupy.
 * Returns the maximum width of all items including the selection prefix.
 */
export function getListWidth(node: IList): number {
  const { items, title } = node.props;
  let maxWidth = 0;

  // Account for title width
  if (title) {
    maxWidth = title.length;
  }

  // Account for item widths (2 chars for prefix + label)
  for (const item of items) {
    const itemWidth = 2 + item.label.length;
    maxWidth = Math.max(maxWidth, itemWidth);
  }

  return maxWidth;
}
