/**
 * AIOS Box Component
 * Renders box containers with borders, padding, and flex layout using Ink.
 */

import React from 'react';
import { Box, Text } from 'ink';
import type { IBox, IVirtualNode, IText } from '../protocol/core';
import { TextComponent } from './text';
import {
  getBorderChars,
  createHorizontalBorder,
  createTitleBar,
  padToWidth,
  cropString,
  type BorderStyle,
} from './utils';

export interface BoxComponentProps {
  node: IBox;
  availableWidth?: number;
  availableHeight?: number;
}

/**
 * Parse dimension value (number or percentage string) to actual pixels.
 */
function parseDimension(
  value: number | string | undefined,
  available: number | undefined
): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'number') return value;

  // Handle percentage strings like "50%" or "100%"
  if (typeof value === 'string' && value.endsWith('%')) {
    const percent = parseFloat(value.slice(0, -1));
    if (!isNaN(percent) && available !== undefined) {
      return Math.floor((percent / 100) * available);
    }
  }

  // Try parsing as a plain number string
  const parsed = parseInt(value, 10);
  if (!isNaN(parsed)) return parsed;

  return undefined;
}

/**
 * Box component for rendering IBox nodes.
 * Handles borders, padding, flex layout, and child rendering.
 */
export function BoxComponent({
  node,
  availableWidth,
  availableHeight,
}: BoxComponentProps): React.ReactElement {
  const {
    flexDirection = 'column',
    padding = 0,
    margin = 0,
    borderStyle,
    borderColor,
    title,
    width,
    height,
  } = node.props;

  const children = node.children || [];

  // Calculate actual dimensions
  const parsedWidth = parseDimension(width, availableWidth);
  const parsedHeight = parseDimension(height, availableHeight);

  // Account for borders in internal width calculation
  const hasBorder = !!borderStyle;
  const borderWidth = hasBorder ? 2 : 0; // Left + right borders
  const internalWidth = parsedWidth !== undefined
    ? Math.max(0, parsedWidth - borderWidth - padding * 2)
    : availableWidth !== undefined
      ? Math.max(0, availableWidth - borderWidth - padding * 2)
      : undefined;

  // Render children
  const renderedChildren = children.map((child, index) => (
    <VirtualNodeComponent
      key={child.id || `child-${index}`}
      node={child}
      availableWidth={internalWidth}
      availableHeight={parsedHeight}
    />
  ));

  // Build the box content
  let content: React.ReactElement;

  if (flexDirection === 'row') {
    content = (
      <Box flexDirection="row" gap={0}>
        {renderedChildren}
      </Box>
    );
  } else {
    content = (
      <Box flexDirection="column" gap={0}>
        {renderedChildren}
      </Box>
    );
  }

  // Apply padding
  if (padding > 0) {
    content = (
      <Box padding={padding}>
        {content}
      </Box>
    );
  }

  // Apply border
  if (hasBorder) {
    content = (
      <BorderWrapper
        style={borderStyle}
        color={borderColor}
        title={title}
        width={parsedWidth ?? availableWidth}
      >
        {content}
      </BorderWrapper>
    );
  }

  // Apply margin (using nested boxes for margin)
  if (margin > 0) {
    content = (
      <Box margin={margin}>
        {content}
      </Box>
    );
  }

  // Apply fixed dimensions
  if (parsedWidth !== undefined || parsedHeight !== undefined) {
    content = (
      <Box
        width={parsedWidth}
        height={parsedHeight}
        flexDirection="column"
      >
        {content}
      </Box>
    );
  }

  return content;
}

/**
 * Border wrapper component that renders borders around content.
 */
interface BorderWrapperProps {
  children: React.ReactNode;
  style?: BorderStyle;
  color?: string;
  title?: string;
  width?: number;
}

function BorderWrapper({ children, style = 'single', color, title, width }: BorderWrapperProps): React.ReactElement {
  const chars = getBorderChars(style);

  // Map border color - Ink's Text component accepts string colors
  const borderColor: string | undefined = color;

  // If we have a title and fixed width, render with title bar
  if (title && width && width > 4) {
    const topBorder = createTitleBar(width, style, title);
    const bottomBorder = createHorizontalBorder(width, style, false);

    return (
      <Box flexDirection="column">
        <Text color={borderColor}>{topBorder}</Text>
        <Box flexDirection="row">
          <Text color={borderColor}>{chars.vertical}</Text>
          <Box flexGrow={1}>
            {children}
          </Box>
          <Text color={borderColor}>{chars.vertical}</Text>
        </Box>
        <Text color={borderColor}>{bottomBorder}</Text>
      </Box>
    );
  }

  // Standard border rendering with top and bottom borders
  const topBorder = createHorizontalBorder(width || 10, style, true);
  const bottomBorder = createHorizontalBorder(width || 10, style, false);

  return (
    <Box flexDirection="column">
      <Text color={borderColor}>{topBorder}</Text>
      <Box flexDirection="row">
        <Text color={borderColor}>{chars.vertical}</Text>
        <Box flexGrow={1}>
          {children}
        </Box>
        <Text color={borderColor}>{chars.vertical}</Text>
      </Box>
      <Text color={borderColor}>{bottomBorder}</Text>
    </Box>
  );
}

/**
 * Generic virtual node component that routes to the appropriate renderer.
 */
interface VirtualNodeComponentProps {
  node: IVirtualNode;
  availableWidth?: number;
  availableHeight?: number;
}

function VirtualNodeComponent({ node, availableWidth, availableHeight }: VirtualNodeComponentProps): React.ReactElement {
  switch (node.type) {
    case 'box':
      return (
        <BoxComponent
          node={node as IBox}
          availableWidth={availableWidth}
          availableHeight={availableHeight}
        />
      );
    case 'text':
      return (
        <TextComponent
          node={node as IText}
          maxWidth={availableWidth}
        />
      );
    default:
      // Fallback for unknown types
      return <Text>{`[Unknown: ${node.type}]`}</Text>;
  }
}

/**
 * Calculate the internal content width of a box.
 *
 * The internal width is the available space inside the box for content,
 * accounting for borders (2 chars) and padding (padding * 2 chars).
 *
 * @param node - The box node to calculate internal width for
 * @param availableWidth - The available width constraint from parent
 * @returns The internal content width, or undefined if not constrained
 *
 * @example
 * ```typescript
 * const box: IBox = {
 *   type: 'box',
 *   props: { width: 20, padding: 2, borderStyle: 'single' }
 * };
 * // Internal width = 20 - 2 (borders) - 4 (padding) = 14
 * const internalWidth = getBoxInternalWidth(box);
 * ```
 */
export function getBoxInternalWidth(node: IBox, availableWidth?: number): number | undefined {
  const { width, padding = 0, borderStyle } = node.props;
  const parsedWidth = parseDimension(width, availableWidth);

  if (parsedWidth === undefined) {
    return availableWidth !== undefined
      ? Math.max(0, availableWidth - (borderStyle ? 2 : 0) - padding * 2)
      : undefined;
  }

  return Math.max(0, parsedWidth - (borderStyle ? 2 : 0) - padding * 2);
}
