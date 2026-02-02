'use client';

import React, { useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Folder,
  File,
  ChevronRight,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface FileNode {
  name: string;
  type: 'folder' | 'file';
  size?: string;
  children?: FileNode[];
}

const MOCK_FILES: FileNode[] = [
  {
    name: '内核 (system)',
    type: 'folder',
    children: [
      { name: 'kernel.sys', type: 'file', size: '128k' },
      { name: 'drivers.idx', type: 'file', size: '12k' },
      { name: 'config.sys', type: 'file', size: '1k' },
    ],
  },
  {
    name: '应用 (bin)',
    type: 'folder',
    children: [
      { name: 'finder.app', type: 'file', size: '45k' },
      { name: 'term.app', type: 'file', size: '22k' },
      { name: 'editor.app', type: 'file', size: '30k' },
    ],
  },
  {
    name: '用户 (user)',
    type: 'folder',
    children: [
      { name: 'readme.txt', type: 'file', size: '2k' },
      { name: 'desktop.dat', type: 'file', size: '5k' },
    ],
  },
];

export function FileSystemModule() {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    '内核 (system)': true,
  });

  const toggle = (name: string) => {
    setExpanded((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const renderNode = (node: FileNode, depth = 0) => {
    const isFolder = node.type === 'folder';
    const isOpen = expanded[node.name];

    return (
      <div key={node.name}>
        <div
          className={cn(
            'flex items-center gap-2 py-1 px-2 hover:bg-zinc-50 cursor-pointer text-[10px] font-bold transition-colors',
            isFolder ? 'text-zinc-900' : 'text-zinc-500'
          )}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
          onClick={() => isFolder && toggle(node.name)}
        >
          {isFolder &&
            (isOpen ? (
              <ChevronDown className="w-3 h-3 text-zinc-300" />
            ) : (
              <ChevronRight className="w-3 h-3 text-zinc-300" />
            ))}
          {isFolder ? (
            <Folder
              className={cn(
                'w-3 h-3',
                isOpen ? 'fill-zinc-900 text-zinc-900' : 'text-zinc-400'
              )}
            />
          ) : (
            <File className="w-3 h-3 text-zinc-300" />
          )}
          <span className="flex-1 truncate">{node.name}</span>
          {!isFolder && (
            <span className="text-[8px] text-zinc-300 font-mono">
              {node.size}
            </span>
          )}
        </div>
        {isFolder &&
          isOpen &&
          node.children?.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-white font-sans">
      <div className="px-4 py-2 border-b border-zinc-100 flex items-center justify-between shrink-0">
        <span className="text-[10px] font-black tracking-widest text-zinc-900">
          磁盘结构视图
        </span>
        <button className="p-1 text-zinc-300 hover:text-zinc-900 transition-colors">
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
      <ScrollArea className="flex-1 py-2">
        {MOCK_FILES.map((node) => renderNode(node))}
      </ScrollArea>
      <div className="p-3 border-t border-zinc-50 bg-zinc-50/30">
        <div className="flex items-center justify-between text-[8px] font-bold text-zinc-400 uppercase">
          <span>状态: 挂载正常</span>
          <span>容量: 20.0 MB</span>
        </div>
      </div>
    </div>
  );
}
