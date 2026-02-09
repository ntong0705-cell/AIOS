/**
 * AIOS Input Component
 * Renders input fields with labels, placeholders, and focus states.
 */

import React from 'react';
import { Text } from 'ink';
import type { IInput } from '../protocol/core';
import { getStringWidth } from '../../lib/char-utils';

interface InputComponentProps {
  node: IInput;
  maxWidth?: number;
  compact?: boolean;
}

export function InputComponent({ node, maxWidth, compact }: InputComponentProps) {
  const { placeholder, value, label, type, focused, _refIndex } = node.props;

  // Determine display value
  let displayValue = value || placeholder || '';

  // Mask password
  if (type === 'password' && value) {
    displayValue = '*'.repeat(value.length);
  }

  // Build bracket style based on compact mode
  let innerContent = compact ? displayValue : ` ${displayValue} `;

  // Add cursor if focused (cursor appears after the value, before the closing bracket)
  if (focused) {
    innerContent = compact ? displayValue + '_' : ` ${displayValue}_`;
  }
  const finalContent = '[' + innerContent + ']';

  // Build full line
  let output = finalContent;
  if (label) {
    output = `${label} ${output}`;
  }
  if (_refIndex) {
    output = `${_refIndex} ${output}`;
  }

  // Apply maxWidth truncation
  if (maxWidth !== undefined && output.length > maxWidth) {
    output = output.slice(0, maxWidth - 1) + '…';
  }

  return <Text>{output}</Text>;
}

export function getInputHeight(_node?: IInput, _compact?: boolean): number {
  return 1;
}

export function getInputWidth(node: IInput, maxWidth?: number, compact?: boolean): number {
  const { value, placeholder, label, focused, _refIndex } = node.props;

  let width = 0;

  // Ref index
  if (_refIndex) {
    width += getStringWidth(_refIndex) + 1; // +1 for space
  }

  // Label
  if (label) {
    width += getStringWidth(label) + 1; // +1 for space
  }

  // Brackets and content
  const content = value || placeholder || '';
  if (compact) {
    width += 2 + getStringWidth(content); // [content]
  } else {
    width += 4 + getStringWidth(content); // [ content ]
  }

  // Cursor
  if (focused) {
    width += 1;
  }

  // Respect maxWidth cap
  if (maxWidth !== undefined) {
    return Math.min(width, maxWidth);
  }

  return width;
}
