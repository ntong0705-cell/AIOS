/**
 * AIOS Input Component
 * Renders an input field with label, placeholder, and focus state using Ink.
 */

import React from 'react';
import { Box, Text } from 'ink';
import type { IInput } from '../protocol/core';
import { getStringWidth, cropString } from './utils';

export interface InputComponentProps {
  node: IInput;
  maxWidth?: number;
}

/**
 * Input component for rendering IInput nodes.
 * Displays an optional label followed by an input box in brackets.
 * When focused, shows a cursor underscore; when blurred, shows plain value.
 * Password type masks characters with asterisks.
 */
export function InputComponent({ node, maxWidth }: InputComponentProps): React.ReactElement {
  const {
    placeholder = '',
    value = '',
    label,
    type = 'text',
    focused = false,
  } = node.props;

  // Calculate effective max width
  const effectiveWidth = maxWidth ?? 80;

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

  // Calculate available space for input content
  // Format: "label [content_]" or "[content_]"
  const labelPrefix = label ? label + ' ' : '';
  const bracketsWidth = 2; // '[' + ']'
  const cursorWidth = focused ? 1 : 0; // '_' when focused
  const availableContentWidth = Math.max(0, effectiveWidth - getStringWidth(labelPrefix) - bracketsWidth - cursorWidth);

  // Truncate content if needed
  const truncatedContent = cropString(innerContent, availableContentWidth);

  // Build the input box display
  const cursorChar = focused ? '_' : '';
  const inputBox = `[ ${truncatedContent}${cursorChar} ]`;

  // Determine colors
  const isPlaceholder = !hasValue && placeholder.length > 0;
  const inputColor = focused ? 'green' : isPlaceholder ? 'gray' : undefined;
  const inputDimColor = isPlaceholder;

  return (
    <Box flexDirection="row">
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
export function getInputWidth(node: IInput, maxWidth?: number): number {
  const { value = '', label, placeholder = '', focused = false } = node.props;

  let width = 0;

  // Label width
  if (label) {
    width += getStringWidth(label) + 1; // +1 for space after label
  }

  // Brackets
  width += 2; // '[' + ']'

  // Content width (accounting for spaces inside brackets)
  const contentWidth = Math.max(
    getStringWidth(value),
    getStringWidth(placeholder)
  );
  width += contentWidth + 2; // +2 for spaces inside brackets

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
