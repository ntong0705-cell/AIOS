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

  // Add ref index prefix if present
  const finalContent = _refIndex
    ? `${_refIndex} ${displayContent}`
    : displayContent;

  // If no max width, render as-is
  if (!maxWidth || maxWidth <= 0) {
    return (
      <Text color={textColor} bold={bold}>
        {finalContent}
      </Text>
    );
  }

  // Adjust max width for ref index prefix
  const effectiveMaxWidth = _refIndex
    ? Math.max(0, maxWidth - getStringWidth(_refIndex) - 1)
    : maxWidth;

  // Handle different wrap modes
  if (wrap === 'truncate') {
    const truncated = truncateText(displayContent, effectiveMaxWidth, '…');
    const output = _refIndex ? `${_refIndex} ${truncated}` : truncated;
    return (
      <Text color={textColor} bold={bold}>
        {output}
      </Text>
    );
  }

  if (wrap === 'truncate-end') {
    const truncated = truncateText(displayContent, effectiveMaxWidth, '');
    const output = _refIndex ? `${_refIndex} ${truncated}` : truncated;
    return (
      <Text color={textColor} bold={bold}>
        {output}
      </Text>
    );
  }

  // Default: wrap mode
  const lines = wrapText(displayContent, effectiveMaxWidth);

  if (lines.length === 1) {
    const output = _refIndex ? `${_refIndex} ${lines[0]}` : lines[0];
    return (
      <Text color={textColor} bold={bold}>
        {output}
      </Text>
    );
  }

  // Multi-line with ref index: add prefix to first line, indent others
  if (_refIndex) {
    const prefixedLines = lines.map((line, index) =>
      index === 0
        ? `${_refIndex} ${line}`
        : ' '.repeat(getStringWidth(_refIndex) + 1) + line
    );
    return (
      <Text color={textColor} bold={bold}>
        {prefixedLines.join('\n')}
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
