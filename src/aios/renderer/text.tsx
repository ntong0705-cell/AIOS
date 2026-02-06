/**
 * AIOS Text Component
 * Renders text content with color, bold, and wrapping support using Ink.
 */

import React from 'react';
import { Text } from 'ink';
import type { IText } from '../protocol/core';
import { wrapText, truncateText, getStringWidth } from './utils';

export interface TextComponentProps {
  node: IText;
  maxWidth?: number;
}

/**
 * Maps color names to Ink-compatible color values.
 * Supports ANSI colors and hex codes.
 */
function mapColor(color?: string): string | undefined {
  if (!color) return undefined;

  // Handle hex colors (Ink supports hex)
  if (color.startsWith('#')) {
    return color;
  }

  // Map common color names to Ink colors
  const colorMap: Record<string, string> = {
    'black': 'black',
    'red': 'red',
    'green': 'green',
    'yellow': 'yellow',
    'blue': 'blue',
    'magenta': 'magenta',
    'cyan': 'cyan',
    'white': 'white',
    'gray': 'gray',
    'grey': 'gray',
    'brightRed': 'redBright',
    'brightGreen': 'greenBright',
    'brightYellow': 'yellowBright',
    'brightBlue': 'blueBright',
    'brightMagenta': 'magentaBright',
    'brightCyan': 'cyanBright',
    'brightWhite': 'whiteBright',
  };

  return colorMap[color] || color;
}

/**
 * Text component for rendering IText nodes.
 * Handles content wrapping, truncation, and styling.
 */
export function TextComponent({ node, maxWidth }: TextComponentProps): React.ReactElement {
  const { content, color, bold, wrap = 'wrap' } = node.props;

  const textColor = mapColor(color);

  // If no max width, render as-is
  if (!maxWidth || maxWidth <= 0) {
    return (
      <Text color={textColor} bold={bold}>
        {content}
      </Text>
    );
  }

  // Handle different wrap modes
  if (wrap === 'truncate') {
    const truncated = truncateText(content, maxWidth, '…');
    return (
      <Text color={textColor} bold={bold}>
        {truncated}
      </Text>
    );
  }

  if (wrap === 'truncate-end') {
    const truncated = truncateText(content, maxWidth, '');
    return (
      <Text color={textColor} bold={bold}>
        {truncated}
      </Text>
    );
  }

  // Default: wrap mode
  const lines = wrapText(content, maxWidth);

  if (lines.length === 1) {
    return (
      <Text color={textColor} bold={bold}>
        {lines[0]}
      </Text>
    );
  }

  return (
    <Text color={textColor} bold={bold}>
      {lines.join('\n')}
    </Text>
  );
}

/**
 * Get the height (number of lines) a text component will occupy.
 * Used for layout calculations.
 */
export function getTextHeight(node: IText, maxWidth?: number): number {
  const { content, wrap = 'wrap' } = node.props;

  if (!maxWidth || maxWidth <= 0 || wrap === 'truncate' || wrap === 'truncate-end') {
    // Count actual newlines in content
    return content.split('\n').length;
  }

  const lines = wrapText(content, maxWidth);
  return lines.length;
}

/**
 * Get the width a text component will occupy.
 */
export function getTextWidth(node: IText, maxWidth?: number): number {
  const { content, wrap = 'wrap' } = node.props;

  if (wrap === 'truncate' || wrap === 'truncate-end') {
    return Math.min(getStringWidth(content), maxWidth || Infinity);
  }

  const lines = wrapText(content, maxWidth ?? Infinity);
  if (lines.length === 0) return 0;
  return Math.max(...lines.map(line => getStringWidth(line)));
}
