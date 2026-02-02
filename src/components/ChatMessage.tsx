'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';

interface ChatMessageProps {
  message: UIMessage;
  className?: string;
}

export function ChatMessage({ message, className }: ChatMessageProps) {
  const { role, parts } = message;
  const [isThoughtExpanded, setIsThoughtExpanded] = useState(false);

  const rawText = parts
    .filter((part) => part.type === 'text')
    .map((part) => (part as any).text)
    .join('');

  const thinkMatch = rawText.match(/<think>([\s\S]*?)<\/think>/);
  const thought = thinkMatch ? thinkMatch[1].trim() : null;
  const mainContent = rawText.replace(/<think>[\s\S]*?<\/think>/, '').trim();

  return (
    <div
      className={cn(
        'flex flex-col gap-1 p-3 pl-4 relative transition-colors font-mono',
        role === 'user' && 'bg-blue-50/10',
        role === 'assistant' && 'bg-white',
        role === 'system' && 'bg-zinc-50/30',
        className
      )}
    >
      <div
        className={cn(
          'absolute left-0 top-0 bottom-0 w-[2px]',
          role === 'user' && 'bg-blue-600',
          role === 'assistant' && 'bg-zinc-900',
          role === 'system' && 'bg-zinc-300'
        )}
      />

      {/* 推理链 - 极致压缩 */}
      {role === 'assistant' && thought && (
        <div className="mb-2 border border-zinc-100 bg-zinc-50/30 rounded-none overflow-hidden font-mono text-[9px]">
          <button
            onClick={() => setIsThoughtExpanded(!isThoughtExpanded)}
            className="w-full flex items-center justify-between px-3 py-1 hover:bg-zinc-100/50 transition-colors"
          >
            <div className="flex items-center gap-2 opacity-40">
              <RotateCcw className="w-2.5 h-2.5" />
              <span className="font-bold uppercase tracking-widest">TRACE</span>
            </div>
            {isThoughtExpanded ? (
              <ChevronUp className="w-3 h-3 text-zinc-300" />
            ) : (
              <ChevronDown className="w-3 h-3 text-zinc-300" />
            )}
          </button>
          {isThoughtExpanded && (
            <div className="px-3 pb-3 text-zinc-400 leading-normal italic whitespace-pre-wrap border-t border-zinc-50 pt-2 font-mono">
              {thought}
            </div>
          )}
        </div>
      )}

      {/* 主体渲染 - 修正 ASCII 断裂和标题问题 */}
      {mainContent && (
        <div
          className={cn(
            'prose prose-zinc max-w-none font-mono text-[10px] leading-[1.4] overflow-hidden',
            'prose-code:before:content-none prose-code:after:content-none',
            role === 'system' ? 'text-zinc-400 italic' : 'text-zinc-800'
          )}
        >
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              // 段落零间距，防止 ASCII 艺术断裂
              p: ({ children }) => (
                <p className="mb-0 last:mb-0 break-words whitespace-pre-wrap font-mono leading-tight">
                  {children}
                </p>
              ),
              // 代码块去背景化
              code: ({ children, className }) => {
                const isInline = !className;
                return isInline ? (
                  <code className="not-prose font-bold font-mono text-[10px] text-zinc-900">
                    {children}
                  </code>
                ) : (
                  <pre className="not-prose bg-transparent border border-zinc-100 p-3 my-1 font-mono text-[10px] overflow-x-auto text-zinc-600 leading-tight">
                    <code className={className}>{children}</code>
                  </pre>
                );
              },
              // 禁用 Markdown 默认标题，统一转为加粗
              h1: ({ children }) => (
                <div className="font-bold border-b border-zinc-100 pb-0.5 mb-1 mt-2 uppercase tracking-tighter">
                  {children}
                </div>
              ),
              h2: ({ children }) => (
                <div className="font-bold mb-1 mt-2">{children}</div>
              ),
              h3: ({ children }) => (
                <div className="font-bold mb-0.5 mt-1">{children}</div>
              ),
              // 修正横线
              hr: () => <div className="h-px bg-zinc-100 my-2 w-full" />,
              // 表格精密化
              table: ({ children }) => (
                <table className="w-full border-collapse border border-zinc-100 my-2 text-[9px] font-mono leading-tight">
                  {children}
                </table>
              ),
              th: ({ children }) => (
                <th className="border border-zinc-100 bg-zinc-50/50 p-1 text-left font-bold">
                  {children}
                </th>
              ),
              td: ({ children }) => (
                <td className="border border-zinc-100 p-1">{children}</td>
              ),
              // 列表项精密化：保持换行
              ul: ({ children }) => (
                <ul className="list-disc pl-4 mb-2 space-y-1">{children}</ul>
              ),
              ol: ({ children }) => (
                <ol className="list-decimal pl-4 mb-2 space-y-1">{children}</ol>
              ),
              li: ({ children }) => (
                <li className="whitespace-pre-wrap break-words">{children}</li>
              ),
            }}
          >
            {mainContent}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
}
