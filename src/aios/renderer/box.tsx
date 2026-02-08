/**
 * AIOS Box Component
 * Renders box containers with borders, padding, and flex layout using Ink.
 *
 * AIOS 1.0 Features:
 * - flexWeight-based layout system for 30x20 grid
 * - Compact mode for minimal spacing
 * - Classic border style support
 */

import React, { createContext, useContext } from 'react';
import { Box, Text } from 'ink';
import type { IBox, IVirtualNode, IText, IList, IInput } from '../protocol/core';
import { TextComponent } from './text';
import { ListComponent } from './list';
import { InputComponent } from './input';
import {
  getBorderChars,
  createHorizontalBorder,
  createTitleBar,
  getCompactSpacing,
  calculateFlexLayout,
  type BorderStyle,
} from './utils';

// Extended border style including 'classic' for compact mode
type ExtendedBorderStyle = BorderStyle | 'classic';

// Layout context to eliminate prop drilling
interface LayoutContextValue {
  availableWidth?: number;
  availableHeight?: number;
  compact: boolean;
}

const LayoutContext = createContext<LayoutContextValue>({
  availableWidth: 30,
  availableHeight: 20,
  compact: false,
});

// Dimension type for parsing
type DimensionValue = number | string | undefined;

// Strategy pattern for dimension parsing
const dimensionStrategies: {
  [key: string]: (value: string, available: number | undefined) => number | undefined;
} = {
  percent: (value, available) => {
    if (available === undefined) return undefined;
    const percent = parseFloat(value.slice(0, -1));
    return isNaN(percent) ? undefined : Math.floor((percent / 100) * available);
  },
  number: (value) => {
    const parsed = parseInt(value, 10);
    return isNaN(parsed) ? undefined : parsed;
  },
};

function getDimensionType(value: string): 'percent' | 'number' {
  return value.endsWith('%') ? 'percent' : 'number';
}

/**
 * Parse dimension value (number or percentage string) to actual pixels.
 */
function parseDimension(value: DimensionValue, available: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'number') return value;

  const type = getDimensionType(value);
  return dimensionStrategies[type](value, available);
}

// Layout calculation utilities
interface SpacingConfig {
  padding: number;
  margin: number;
  borderWidth: number;
}

function getSpacing(node: IBox, inheritedCompact: boolean): SpacingConfig {
  const { padding: rawPadding = 0, margin: rawMargin = 0, borderStyle } = node.props;
  const isCompact = node.props.compact ?? inheritedCompact;

  return {
    padding: getCompactSpacing(rawPadding, isCompact),
    margin: isCompact ? 0 : rawMargin,
    borderWidth: borderStyle ? 2 : 0,
  };
}

function getBorderStyle(node: IBox, inheritedCompact: boolean): ExtendedBorderStyle | undefined {
  const { borderStyle: rawBorderStyle, compact: nodeCompact } = node.props;
  const isCompact = nodeCompact ?? inheritedCompact;
  return isCompact && !rawBorderStyle ? 'classic' : rawBorderStyle;
}

/**
 * Calculate internal content dimensions accounting for borders and padding.
 */
function calculateInternalDimension(
  parsed: number | undefined,
  available: number | undefined,
  spacing: SpacingConfig
): number | undefined {
  const base = parsed ?? available;
  if (base === undefined) return undefined;

  const totalSpacing = spacing.borderWidth + spacing.padding * 2;
  return Math.max(0, base - totalSpacing);
}

interface InternalDimensions {
  width: number | undefined;
  height: number | undefined;
}

function calculateInternalDimensions(
  node: IBox,
  availableWidth: number | undefined,
  availableHeight: number | undefined,
  spacing: SpacingConfig
): InternalDimensions {
  const parsedWidth = parseDimension(node.props.width, availableWidth);
  const parsedHeight = parseDimension(node.props.height, availableHeight);

  return {
    width: calculateInternalDimension(parsedWidth, availableWidth, spacing),
    height: calculateInternalDimension(parsedHeight, availableHeight, spacing),
  };
}

// Layout builder for composing box layers
interface BoxLayout {
  content: React.ReactElement;
  parsedWidth?: number;
  parsedHeight?: number;
}

function buildBoxLayout(
  children: React.ReactNode,
  flexDirection: 'row' | 'column',
  spacing: SpacingConfig,
  borderStyle: ExtendedBorderStyle | undefined,
  borderColor: string | undefined,
  title: string | undefined,
  parsedWidth: number | undefined,
  availableWidth: number | undefined,
  margin: number
): BoxLayout {
  // Base content with flex direction
  let content: React.ReactElement = (
    <Box flexDirection={flexDirection} gap={0}>
      {children}
    </Box>
  );

  // Apply padding
  if (spacing.padding > 0) {
    content = <Box padding={spacing.padding}>{content}</Box>;
  }

  // Apply border - use availableWidth as fallback for title rendering
  if (borderStyle) {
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

  // Apply margin (skip if compact)
  if (margin > 0) {
    content = <Box margin={margin}>{content}</Box>;
  }

  return { content, parsedWidth, parsedHeight: undefined };
}

export interface BoxComponentProps {
  node: IBox;
  availableWidth?: number;
  availableHeight?: number;
  compact?: boolean;
}

/**
 * Box component for rendering IBox nodes.
 * Handles borders, padding, flex layout with flexWeight support, and child rendering.
 */
export function BoxComponent({
  node,
  availableWidth,
  availableHeight,
  compact = false,
}: BoxComponentProps): React.ReactElement {
  const { flexDirection = 'column', borderColor, title } = node.props;
  const children = node.children || [];

  // Get layout configuration
  const spacing = getSpacing(node, compact);
  const borderStyle = getBorderStyle(node, compact);
  const parsedWidth = parseDimension(node.props.width, availableWidth);

  // Calculate internal dimensions for children
  const internal = calculateInternalDimensions(node, availableWidth, availableHeight, spacing);

  // Calculate flex layout for children
  const hasFlexChildren = children.some((c) => c.flexWeight);
  const flexLayout = hasFlexChildren
    ? calculateFlexLayout(
        children,
        internal.width ?? availableWidth ?? 30,
        internal.height ?? availableHeight ?? 20,
        flexDirection
      )
    : null;

  // Render children with calculated dimensions
  const renderedChildren = children.map((child, index) => {
    const flexDimensions = flexLayout?.dimensions[index];
    return (
      <VirtualNodeComponent
        key={child.id || `child-${index}`}
        node={child}
        availableWidth={flexDimensions?.width ?? internal.width}
        availableHeight={flexDimensions?.height ?? internal.height}
        compact={compact}
      />
    );
  });

  // Build the box layout
  // Ensure non-empty children by adding a space if renderedChildren is empty
  const finalChildren = renderedChildren.length === 0
    ? [<Text key="empty"> </Text>]
    : renderedChildren;
  const { content } = buildBoxLayout(
    finalChildren,
    flexDirection,
    spacing,
    borderStyle,
    borderColor,
    title,
    parsedWidth,
    availableWidth,
    spacing.margin
  );

  // Ensure boxes always render something visible by adding a space if content would be empty
  const safeContent = children.length === 0 && !borderStyle
    ? <><Text> </Text>{content}</>
    : content;

  // Apply fixed dimensions wrapper if needed
  if (parsedWidth !== undefined) {
    return (
      <Box width={parsedWidth} flexDirection="column">
        {safeContent}
      </Box>
    );
  }

  // Use availableWidth, parsedWidth, or default 30 as fallback
  const finalWidth = parsedWidth ?? availableWidth ?? 30;
  return (
    <Box width={finalWidth} flexDirection="column">
      {safeContent}
    </Box>
  );
}

/**
 * Border wrapper component that renders borders around content.
 */
interface BorderWrapperProps {
  children: React.ReactNode;
  style?: ExtendedBorderStyle;
  color?: string;
  title?: string;
  width?: number;
}

function BorderWrapper({ children, style = 'single', color, title, width }: BorderWrapperProps): React.ReactElement {
  const chars = getBorderChars(style as BorderStyle);
  const hasTitle = title && width && width > 4;

  const topBorder = hasTitle
    ? createTitleBar(width, style as BorderStyle, title)
    : createHorizontalBorder(width || 10, style as BorderStyle, true);

  const bottomBorder = createHorizontalBorder(width || 10, style as BorderStyle, false);

  return (
    <Box flexDirection="column">
      <Text color={color}>{topBorder}</Text>
      <Box flexDirection="row">
        <Text color={color}>{chars.vertical}</Text>
        <Box flexGrow={1}>{children}</Box>
        <Text color={color}>{chars.vertical}</Text>
      </Box>
      <Text color={color}>{bottomBorder}</Text>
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
  compact?: boolean;
}

function VirtualNodeComponent({ node, availableWidth, availableHeight, compact }: VirtualNodeComponentProps): React.ReactElement {
  switch (node.type) {
    case 'box':
      return (
        <BoxComponent
          node={node as IBox}
          availableWidth={availableWidth}
          availableHeight={availableHeight}
          compact={compact}
        />
      );
    case 'text':
      return <TextComponent node={node as IText} maxWidth={availableWidth} compact={compact} />;
    case 'list':
      return <ListComponent node={node as IList} maxWidth={availableWidth} compact={compact} />;
    case 'input':
      return <InputComponent node={node as IInput} maxWidth={availableWidth} compact={compact} />;
    default:
      return <Text>{`[Unknown: ${node.type}]`}</Text>;
  }
}

// Internal dimension calculation for external use
interface InternalDimensionParams {
  dimension: DimensionValue;
  available?: number;
  padding: number;
  hasBorder: boolean;
}

function calculateInternalDimensionExternal(params: InternalDimensionParams): number | undefined {
  const { dimension, available, padding, hasBorder } = params;
  const parsed = parseDimension(dimension, available);
  const borderWidth = hasBorder ? 2 : 0;
  const totalSpacing = borderWidth + padding * 2;

  if (parsed === undefined) {
    return available !== undefined ? Math.max(0, available - totalSpacing) : undefined;
  }

  return Math.max(0, parsed - totalSpacing);
}

/**
 * Calculate the internal content width of a box.
 *
 * The internal width is the available space inside the box for content,
 * accounting for borders (2 chars) and padding (padding * 2 chars).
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
export function getBoxInternalWidth(node: IBox, availableWidth?: number, compact?: boolean): number | undefined {
  const { width, padding: rawPadding = 0, borderStyle } = node.props;
  const padding = getCompactSpacing(rawPadding, compact);

  return calculateInternalDimensionExternal({
    dimension: width,
    available: availableWidth,
    padding,
    hasBorder: !!borderStyle,
  });
}

/**
 * Calculate the internal content height of a box.
 */
export function getBoxInternalHeight(node: IBox, availableHeight?: number, compact?: boolean): number | undefined {
  const { height, padding: rawPadding = 0, borderStyle } = node.props;
  const padding = getCompactSpacing(rawPadding, compact);

  return calculateInternalDimensionExternal({
    dimension: height,
    available: availableHeight,
    padding,
    hasBorder: !!borderStyle,
  });
}
