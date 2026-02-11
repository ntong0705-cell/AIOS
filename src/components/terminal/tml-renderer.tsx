'use client';

import React, { useMemo } from 'react';
import Ansi from 'ansi-to-react';
import { StreamingTMLParser } from '@/services/tml/parser';
import { cn } from '@/lib/utils';

interface TMLRendererProps {
  content: string;
  className?: string;
}

export const TMLRenderer: React.FC<TMLRendererProps> = ({ content, className }) => {
  const ansiOutput = useMemo(() => {
    if (!content || !content.trim()) return "";
    
    const parser = new StreamingTMLParser();
    parser.feed(content);
    parser.flush();
    const frame = parser.getFrame();
    
    // If the parser returned almost nothing but the content has text, 
    // it's likely non-TML action tags (like <invoke>). Show them as code/text.
    if (!frame.trim() && content.trim()) {
      return `\x1b[33m[ACTION]\x1b[0m ${content.trim()}`;
    }
    
    return frame;
  }, [content]);

  return (
    <div className={cn("font-mono text-sm leading-relaxed whitespace-pre-wrap break-words", className)}>
      <Ansi>{ansiOutput}</Ansi>
    </div>
  );
};
