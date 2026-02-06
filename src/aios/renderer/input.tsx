/**
 * AIOS Input Component
 * Renders an input field with label, placeholder, and focus state using Ink.
 *
 * AIOS 1.0 Features:
 * - Compact mode for minimal spacing
 * - Auto-indexing support with ref indices
 * - Minimal bracket style in compact mode
 */

import React from 'react';
import { Box, Text } from 'ink';
import type { IInput } from '../protocol/core';
import { getStringWidth, cropString } from './utils';

export interface InputComponentProps {
  node: IInput;
  maxWidth?: number;
  compact?: boolean;
}

/**
 * Input component for rendering IInput nodes.
 * Displays an optional label followed by an input box in brackets.
 * When focused, shows a cursor underscore; when blurred, shows plain value.
 * Password type masks characters with asterisks.
 */
export function InputComponent({ node, maxWidth, compact }: InputComponentProps): React.ReactElement {
  const {
    placeholder = '',
    value = '',
    label,
    type = 'text',
    focused = false,
    _refIndex, // Auto-generated ref index from RefIndexer
  } = node.props;

  // Calculate effective max width
  const effectiveMaxWidth = maxWidth ?? (compact ? 30 : 80);

  // Adjust for ref index prefix
  const refPrefixWidth = _refIndex ? getStringWidth(_refIndex) + 1 : 0;
  const availableWidth = Math.max(0, effectiveMaxWidth - refPrefixWidth);

  // Determine display value
  const hasValue = value.length > 0;
  const isPassword = type === 'password';

  // For password, mask with asterisks
  const displayValue = isPassword && hasValue
    ? '*'.repeat(getStringWidth(value))
    : value;

  // Determine what goes inside the brackets
  let innerContent: string;
  if (hasValue) {
    innerContent = displayValue;
  } else if (placeholder) {
    innerContent = placeholder;
  } else {
    innerContent = '';
  }

  // In compact mode, use minimal bracket style
  const bracketStyle = compact
    ? { open: '[', close: ']', padding: 0 }
    : { open: '[ ', close: ' ]', padding: 2 };

  // Calculate available space for input content
  // Format: "ref label [content_]" or "[content_]"
  const labelPrefix = label ? label + ' ' : '';
  const bracketsWidth = bracketStyle.padding + 2; // Account for brackets and spaces
  const cursorWidth = focused ? 1 : 0; // '_' when focused
  const availableContentWidth = Math.max(
    0,
    availableWidth - getStringWidth(labelPrefix) - bracketsWidth - cursorWidth
  );

  // Truncate content if needed
  const truncatedContent = cropString(innerContent, availableContentWidth);

  // Build the input box display
  const cursorChar = focused ? '_' : '';
  const inputBox = compact
    ? `[${truncatedContent}${cursorChar}]`
    : `[ ${truncatedContent}${cursorChar} ]`;

  // Determine colors
  const isPlaceholder = !hasValue && placeholder.length > 0;
  const inputColor = focused ? 'green' : isPlaceholder ? 'gray' : undefined;
  const inputDimColor = isPlaceholder;

  // Build the full output with ref index prefix
  const refPrefix = _refIndex ? `${_refIndex} ` : '';

  return (
    <Box flexDirection="row">
      <Text>{refPrefix}</Text>
      {label && (
        <Text>{labelPrefix}</Text>
      )}
      <Text color={inputColor} dimColor={inputDimColor}>
        {inputBox}
      </Text>
    </Box>
  );
}

/**
 * Get the height (number of lines) an input component will occupy.
 * Input is always a single line.
 */
export function getInputHeight(): number {
  return 1;
}

/**
 * Get the width an input component will occupy.
 * Includes label, brackets, content, and cursor.
 */
export function getInputWidth(node: IInput, maxWidth?: number, compact?: boolean): number {
  const {
    value = '',
    label,
    placeholder = '',
    focused = false,
    _refIndex,
  } = node.props;

  let width = 0;

  // Ref index prefix
  if (_refIndex) {
    width += getStringWidth(_refIndex) + 1;
  }

  // Label width
  if (label) {
    width += getStringWidth(label) + 1; // +1 for space after label
  }

  // Brackets
  width += compact ? 2 : 4; // '[]' vs '[  ]' with spaces

  // Content width
  const contentWidth = Math.max(
    getStringWidth(value),
    getStringWidth(placeholder)
  );
  width += contentWidth;

  // Cursor when focused
  if (focused) {
    width += 1;
  }

  // Cap at maxWidth if provided
  if (maxWidth !== undefined) {
    width = Math.min(width, maxWidth);
  }

  return width;
}
