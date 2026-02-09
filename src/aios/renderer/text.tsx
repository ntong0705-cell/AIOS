/**
 * AIOS Text Component
 * Renders text nodes with support for colors, styling, and animations.
 */

import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import type { IText } from '../protocol/core';

interface TextComponentProps {
  node: IText;
  maxWidth?: number;
  compact?: boolean;
}

export function TextComponent({ node, maxWidth, compact }: TextComponentProps) {
  const { content, color, bold, wrap, animation, _refIndex } = node.props;
  const [displayContent, setDisplayContent] = useState(animation === 'typewriter' ? '' : content);

  // Typewriter animation effect
  useEffect(() => {
    if (animation !== 'typewriter') {
      setDisplayContent(content);
      return;
    }

    setDisplayContent('');
    let index = 0;
    const delay = compact ? 30 : 50;

    const timer = setInterval(() => {
      if (index < content.length) {
        setDisplayContent(content.slice(0, index + 1));
        index++;
      } else {
        clearInterval(timer);
      }
    }, delay);

    return () => clearInterval(timer);
  }, [content, animation, compact]);

  // Process content with ref index prefix
  let finalContent = displayContent;
  if (_refIndex) {
    const lines = displayContent.split('\n');
    lines[0] = `${_refIndex} ${lines[0]}`;
    finalContent = lines.join('\n');
  }

  // Apply wrapping/truncation
  if (maxWidth !== undefined) {
    finalContent = processWidth(finalContent, maxWidth, wrap);
  }

  return (
    <Text color={color} bold={bold}>
      {finalContent}
    </Text>
  );
}

function processWidth(content: string, maxWidth: number, wrap?: string): string {
  const lines = content.split('\n');
  const processedLines: string[] = [];

  for (const line of lines) {
    if (line.length <= maxWidth) {
      processedLines.push(line);
      continue;
    }

    if (wrap === 'truncate') {
      processedLines.push(line.slice(0, maxWidth - 1) + '…');
    } else if (wrap === 'truncate-end') {
      processedLines.push(line.slice(0, maxWidth));
    } else {
      // Default wrap - break at word boundaries when possible
      let remaining = line;
      while (remaining.length > 0) {
        if (remaining.length <= maxWidth) {
          processedLines.push(remaining);
          break;
        }
        // Try to find a space to break at
        let breakPoint = maxWidth;
        const lastSpace = remaining.lastIndexOf(' ', maxWidth);
        if (lastSpace > 0) {
          breakPoint = lastSpace;
        }
        processedLines.push(remaining.slice(0, breakPoint));
        remaining = remaining.slice(breakPoint).trimStart();
      }
    }
  }

  return processedLines.join('\n');
}
