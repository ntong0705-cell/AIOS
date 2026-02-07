/**
 * AIOS Text Component
 * Renders text content with color, bold, wrapping support, and typewriter animation using Ink.
 *
 * AIOS 1.0 Features:
 * - Typewriter animation effect
 * - Compact mode support
 * - Ref index prefix display
 */

import React, { useState, useEffect } from 'react';
import { Text } from 'ink';
import type { IText } from '../protocol/core';
import { wrapText, truncateText, getStringWidth } from './utils';

export interface TextComponentProps {
  node: IText;
  maxWidth?: number;
  compact?: boolean;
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
 * Handles content wrapping, truncation, styling, and typewriter animation.
 */
export function TextComponent({ node, maxWidth, compact }: TextComponentProps): React.ReactElement {
  const {
    content,
    color,
    bold,
    wrap = 'wrap',
    animation,
    _refIndex, // Auto-generated ref index from RefIndexer
  } = node.props;

  const textColor = mapColor(color);

  // Handle typewriter animation
  const [displayContent, setDisplayContent] = useState(() => {
    if (animation === 'typewriter') {
      return ''; // Start empty for typewriter effect
    }
    return content;
  });

  useEffect(() => {
    if (animation !== 'typewriter') {
      setDisplayContent(content);
      return;
    }

    // Reset state when animation starts to prevent stale content
    setDisplayContent('');

    // Typewriter animation
    let currentIndex = 0;
    const charDelay = compact ? 30 : 50; // Faster in compact mode

    const intervalId = setInterval(() => {
      currentIndex++;
      if (currentIndex <= content.length) {
        setDisplayContent(content.slice(0, currentIndex));
      } else {
        clearInterval(intervalId);
      }
    }, charDelay);

    return () => clearInterval(intervalId);
  }, [content, animation, compact]);

  // Calculate effective max width accounting for ref index prefix
  const refPrefixWidth = _refIndex ? getStringWidth(_refIndex) + 1 : 0;
  const effectiveMaxWidth = maxWidth && maxWidth > 0
    ? Math.max(0, maxWidth - refPrefixWidth)
    : undefined;

  // Helper to add ref index prefix to content
  const addPrefix = (content: string): string =>
    _refIndex ? `${_refIndex} ${content}` : content;

  // Helper to prefix first line and indent subsequent lines
  const prefixLines = (lines: string[]): string => {
    if (!_refIndex || lines.length === 0) return lines.join('\n');
    const indent = ' '.repeat(refPrefixWidth);
    return lines.map((line, i) => (i === 0 ? `${_refIndex} ${line}` : indent + line)).join('\n');
  };

  // If no max width, render as-is
  if (!effectiveMaxWidth) {
    return (
      <Text color={textColor} bold={bold}>
        {addPrefix(displayContent)}
      </Text>
    );
  }

  // Handle different wrap modes using lookup
  const wrapHandlers: Record<string, () => React.ReactElement> = {
    truncate: () => (
      <Text color={textColor} bold={bold}>
        {addPrefix(truncateText(displayContent, effectiveMaxWidth, '…'))}
      </Text>
    ),
    'truncate-end': () => (
      <Text color={textColor} bold={bold}>
        {addPrefix(truncateText(displayContent, effectiveMaxWidth, ''))}
      </Text>
    ),
    wrap: () => {
      const lines = wrapText(displayContent, effectiveMaxWidth);
      return (
        <Text color={textColor} bold={bold}>
          {lines.length === 1 ? addPrefix(lines[0]) : prefixLines(lines)}
        </Text>
      );
    },
  };

  return (wrapHandlers[wrap] || wrapHandlers.wrap)();
}

/**
 * Get the height (number of lines) a text component will occupy.
 * Used for layout calculations.
 */
export function getTextHeight(node: IText, maxWidth?: number): number {
  const { content, wrap = 'wrap', _refIndex } = node.props;

  // Adjust max width for ref index prefix
  const effectiveMaxWidth = _refIndex && maxWidth
    ? Math.max(0, maxWidth - getStringWidth(_refIndex) - 1)
    : maxWidth;

  if (!effectiveMaxWidth || effectiveMaxWidth <= 0 || wrap === 'truncate' || wrap === 'truncate-end') {
    // Count actual newlines in content
    return content.split('\n').length;
  }

  const lines = wrapText(content, effectiveMaxWidth);
  return lines.length;
}

/**
 * Get the width a text component will occupy.
 */
export function getTextWidth(node: IText, maxWidth?: number): number {
  const { content, wrap = 'wrap', _refIndex } = node.props;

  // Adjust max width for ref index prefix
  const effectiveMaxWidth = _refIndex && maxWidth
    ? Math.max(0, maxWidth - getStringWidth(_refIndex) - 1)
    : maxWidth;

  if (wrap === 'truncate' || wrap === 'truncate-end') {
    const width = Math.min(getStringWidth(content), effectiveMaxWidth || Infinity);
    return _refIndex ? width + getStringWidth(_refIndex) + 1 : width;
  }

  const lines = wrapText(content, effectiveMaxWidth ?? Infinity);
  if (lines.length === 0) return 0;
  const maxLineWidth = Math.max(...lines.map(line => getStringWidth(line)));
  return _refIndex ? maxLineWidth + getStringWidth(_refIndex) + 1 : maxLineWidth;
}
