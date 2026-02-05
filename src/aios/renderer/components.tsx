import React from 'react';
import { Box, Text } from 'ink';
import TextInput from 'ink-text-input';
import stringWidth from 'string-width';
import type {
  UIComponent,
  BoxProps,
  TextProps,
  InputProps,
  SelectProps,
} from '../protocol/schema';

// Border character mappings
const BORDER_STYLES = {
  single: {
    topLeft: '┌',
    topRight: '┐',
    bottomLeft: '└',
    bottomRight: '┘',
    horizontal: '─',
    vertical: '│',
  },
  double: {
    topLeft: '╔',
    topRight: '╗',
    bottomLeft: '╚',
    bottomRight: '╝',
    horizontal: '═',
    vertical: '║',
  },
  round: {
    topLeft: '╭',
    topRight: '╮',
    bottomLeft: '╰',
    bottomRight: '╯',
    horizontal: '─',
    vertical: '│',
  },
  bold: {
    topLeft: '┏',
    topRight: '┓',
    bottomLeft: '┗',
    bottomRight: '┛',
    horizontal: '━',
    vertical: '┃',
  },
};

// Color mapping for Ink Text component
const COLOR_MAP: Record<string, string> = {
  black: 'black',
  red: 'red',
  green: 'green',
  yellow: 'yellow',
  blue: 'blue',
  magenta: 'magenta',
  cyan: 'cyan',
  white: 'white',
  gray: 'gray',
  grey: 'gray',
};

// Helper to get color for Ink
function getInkColor(color?: string): string | undefined {
  if (!color) return undefined;
  return COLOR_MAP[color.toLowerCase()] || color;
}

/**
 * Get visible width of a string, accounting for wide characters (CJK, emoji)
 * 1 CJK character = 2 units
 */
export function getVisibleWidth(str: string): number {
  return stringWidth(str);
}

/**
 * Pad a line to target visible width, accounting for wide characters
 */
export function padLine(str: string, targetWidth: number): string {
  const visibleWidth = getVisibleWidth(str);
  const padding = Math.max(0, targetWidth - visibleWidth);
  return str + ' '.repeat(padding);
}

/**
 * Truncate a string to fit within target visible width
 */
export function truncateToWidth(str: string, targetWidth: number): string {
  let result = '';
  let width = 0;

  for (const char of str) {
    const charWidth = getVisibleWidth(char);
    if (width + charWidth > targetWidth) {
      break;
    }
    result += char;
    width += charWidth;
  }

  return result;
}

// Box component with border support - Absolute Constraint System
export function BoxComponent({
  props,
  children,
  maxWidth = 30,
  maxHeight = 20,
}: {
  props: BoxProps;
  children?: React.ReactNode;
  maxWidth?: number;
  maxHeight?: number;
}): React.ReactElement {
  const {
    direction = 'column',
    borderStyle,
    title,
    padding = 0,
    width,
    height,
  } = props;

  // Calculate dimensions - strict constraint
  const boxWidth = Math.min(
    typeof width === 'number' ? width : maxWidth,
    maxWidth
  );
  const boxHeight = Math.min(
    typeof height === 'number' ? height : maxHeight,
    maxHeight
  );

  const border = borderStyle ? BORDER_STYLES[borderStyle] : null;

  // Build border elements
  if (border) {
    // Content area inside borders (accounting for padding)
    const contentWidth = Math.max(0, boxWidth - 2 - padding * 2);
    const contentHeight = Math.max(0, boxHeight - 2 - padding * 2);
    const borderedWidth = boxWidth - 2; // Width including padding area

    // Calculate top border with title
    const titlePart = title ? ` ${title} ` : '';
    const titleWidth = getVisibleWidth(titlePart);
    const remainingWidth = Math.max(0, boxWidth - 2 - titleWidth);
    const leftBorder = border.horizontal.repeat(Math.floor(remainingWidth / 2));
    const rightBorder = border.horizontal.repeat(Math.ceil(remainingWidth / 2));
    const topBorder = `${border.topLeft}${leftBorder}${titlePart}${rightBorder}${border.topRight}`;
    const bottomBorder = `${border.bottomLeft}${border.horizontal.repeat(boxWidth - 2)}${border.bottomRight}`;

    // Process children to apply constraints
    const processedChildren = React.Children.toArray(children).slice(
      0,
      contentHeight
    );
    const childCount = processedChildren.length;
    const emptyLines = Math.max(0, contentHeight - childCount);

    return (
      <Box flexDirection="column" width={boxWidth} height={boxHeight}>
        <Text>{topBorder}</Text>
        {/* Top padding rows */}
        {padding > 0 &&
          Array.from({ length: padding }).map((_, i) => (
            <Text key={`pad-top-${i}`}>
              {`${border.vertical}${' '.repeat(borderedWidth)}${border.vertical}`}
            </Text>
          ))}
        {/* Content rows with borders */}
        {processedChildren.map((child, index) => {
          const lineKey = `content-${index}`;
          // For Text elements, extract content and format with border
          if (React.isValidElement(child) && child.type === Text) {
            const textContent = String(
              (child.props as { children?: React.ReactNode }).children || ''
            );
            const truncated = truncateToWidth(textContent, contentWidth);
            const padded = padLine(truncated, contentWidth);
            const leftPad = ' '.repeat(padding);
            const rightPad = ' '.repeat(padding);
            return (
              <Text key={lineKey}>
                {`${border.vertical}${leftPad}${padded}${rightPad}${border.vertical}`}
              </Text>
            );
          }
          // For other elements, render in bordered row with padding
          return (
            <Box key={lineKey} flexDirection="row" height={1}>
              <Text>{border.vertical}</Text>
              <Text>{' '.repeat(padding)}</Text>
              <Box width={contentWidth} height={1}>
                {child}
              </Box>
              <Text>{' '.repeat(padding)}</Text>
              <Text>{border.vertical}</Text>
            </Box>
          );
        })}
        {/* Empty filler rows */}
        {Array.from({ length: emptyLines }).map((_, i) => (
          <Text key={`empty-${i}`}>
            {`${border.vertical}${' '.repeat(borderedWidth)}${border.vertical}`}
          </Text>
        ))}
        {/* Bottom padding rows */}
        {padding > 0 &&
          Array.from({ length: padding }).map((_, i) => (
            <Text key={`pad-bottom-${i}`}>
              {`${border.vertical}${' '.repeat(borderedWidth)}${border.vertical}`}
            </Text>
          ))}
        <Text>{bottomBorder}</Text>
      </Box>
    );
  }

  // No border - simple container with strict constraints
  return (
    <Box
      flexDirection={direction as 'column' | 'row'}
      padding={padding}
      width={boxWidth}
      height={boxHeight}
    >
      {children}
    </Box>
  );
}

// Text component with wide character support
export function TextComponent({
  props,
  maxWidth = 30,
}: {
  props: TextProps;
  maxWidth?: number;
}): React.ReactElement {
  const { content, color, bold, align = 'left' } = props;

  // Truncate content to fit visible width
  const truncated = truncateToWidth(content, maxWidth);

  // Calculate padding based on visible width
  const visibleWidth = getVisibleWidth(truncated);
  const padding = Math.max(0, maxWidth - visibleWidth);

  let displayContent = truncated;

  if (align === 'center') {
    const leftPad = Math.floor(padding / 2);
    const rightPad = padding - leftPad;
    displayContent = ' '.repeat(leftPad) + truncated + ' '.repeat(rightPad);
  } else if (align === 'right') {
    displayContent = ' '.repeat(padding) + truncated;
  } else {
    // left align - pad to fill width
    displayContent = truncated + ' '.repeat(padding);
  }

  return (
    <Text color={getInkColor(color)} bold={bold}>
      {displayContent}
    </Text>
  );
}

// Input component
export function InputComponent({
  props,
  maxWidth = 30,
}: {
  props: InputProps;
  maxWidth?: number;
}): React.ReactElement {
  const { placeholder, value = '', label } = props;

  const labelText = label ? `${label} ` : '';
  const labelWidth = getVisibleWidth(labelText);
  const inputWidth = Math.max(0, maxWidth - labelWidth);

  return (
    <Box>
      {label && <Text>{labelText}</Text>}
      <TextInput
        value={value}
        onChange={() => {}}
        placeholder={
          placeholder ? truncateToWidth(placeholder, inputWidth) : undefined
        }
        showCursor
      />
    </Box>
  );
}

// Custom Select component - lightweight, no external dependency
export function SelectComponent({
  props,
  maxWidth = 30,
}: {
  props: SelectProps;
  maxWidth?: number;
}): React.ReactElement {
  const { options, label } = props;
  const selectedIndex = props.selectedIndex ?? 0;

  return (
    <Box flexDirection="column">
      {label && <Text>{truncateToWidth(label, maxWidth)}</Text>}
      {options.map((opt, index) => {
        const isSelected = index === selectedIndex;
        const prefix = isSelected ? '> ' : '  ';
        const line = prefix + opt.label;
        const truncated = truncateToWidth(line, maxWidth);
        const padded = padLine(truncated, maxWidth);

        return (
          <Text key={opt.value} bold={isSelected}>
            {padded}
          </Text>
        );
      })}
    </Box>
  );
}

// Divider component
export function DividerComponent({
  props,
  maxWidth = 30,
}: {
  props: { id: string };
  maxWidth?: number;
}): React.ReactElement {
  return <Text>{'─'.repeat(maxWidth)}</Text>;
}

// Component factory - maps UIComponent to React element
export function ComponentFactory({
  component,
  maxWidth = 30,
  maxHeight = 20,
}: {
  component: UIComponent;
  maxWidth?: number;
  maxHeight?: number;
}): React.ReactElement {
  switch (component.type) {
    case 'box': {
      const { borderStyle, padding = 0 } = component.props;
      // Calculate available space for children - strict constraint propagation
      const borderOffset = borderStyle ? 2 : 0;
      const paddingOffset = padding * 2;
      const childMaxWidth = Math.max(
        0,
        maxWidth - borderOffset - paddingOffset
      );
      const childMaxHeight = Math.max(
        0,
        maxHeight - borderOffset - paddingOffset
      );

      return (
        <BoxComponent
          props={component.props}
          maxWidth={maxWidth}
          maxHeight={maxHeight}
        >
          {component.props.children?.map((child, index) => (
            <ComponentFactory
              key={`${child.props.id}-${index}`}
              component={child}
              maxWidth={childMaxWidth}
              maxHeight={Math.max(
                1,
                Math.floor(
                  childMaxHeight / (component.props.children?.length || 1)
                )
              )}
            />
          ))}
        </BoxComponent>
      );
    }

    case 'text':
      return <TextComponent props={component.props} maxWidth={maxWidth} />;

    case 'input':
      return <InputComponent props={component.props} maxWidth={maxWidth} />;

    case 'select':
      return <SelectComponent props={component.props} maxWidth={maxWidth} />;

    case 'divider':
      return <DividerComponent props={component.props} maxWidth={maxWidth} />;

    default:
      return <Text>Unknown component</Text>;
  }
}
