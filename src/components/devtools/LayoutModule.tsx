'use client';

import React from 'react';
import { Layout, Box, Zap, AlertTriangle } from 'lucide-react';

interface LayoutModuleProps {
  onApplyTemplate: (template: string) => void;
}

const TEMPLATES = [
  {
    name: '文件浏览器',
    category: '系统',
    content: `[ 文件  编辑  查看 ]
------------------------------
| 名称       | 大小  | 类型  |
|------------|-------|-------|
| > 系统     | --    | 目录  |
|   内核     | 128K  | 二进制|
|   用户     | --    | 目录  |
| config.sys | 1K    | 文本  |
------------------------------`,
  },
  {
    name: '窗口堆叠',
    category: '布局',
    content: `  +-----------+
  | 窗口 A    |---+
  |           | B |
  +-----------+   |
      +-----------+`,
  },
  {
    name: '中文字符压力测试',
    category: '调试',
    content: `测试 (Test)
宽字符: 【中】【文】【测】【试】
混合: A【中】B【文】C
边界: 1234567890123456789012345678【测】`,
  },
  {
    name: '高密度网格',
    category: '调试',
    content: Array(10).fill('+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-').join('\n'),
  },
];

export function LayoutModule({ onApplyTemplate }: LayoutModuleProps) {
  return (
    <div className="p-6 space-y-6 bg-white">
      <div className="flex items-center justify-between text-[11px] font-bold text-zinc-900 border-b border-zinc-100 pb-2">
        内置布局预设
      </div>

      <div className="grid grid-cols-1 gap-2">
        {TEMPLATES.map((tpl) => (
          <button
            key={tpl.name}
            onClick={() => onApplyTemplate(tpl.content)}
            className="flex items-center justify-between p-3 bg-zinc-50 border border-zinc-200 hover:border-zinc-900 hover:bg-white transition-all text-left group"
          >
            <div>
              <div className="text-[11px] font-bold text-zinc-900">
                {tpl.name}
              </div>
              <div className="text-[9px] text-zinc-400 mt-0.5">
                {tpl.category}
              </div>
            </div>
            <div className="text-[10px] font-bold text-zinc-300 opacity-0 group-hover:opacity-100">
              应用
            </div>
          </button>
        ))}
      </div>

      <div className="p-4 bg-zinc-50 border border-zinc-100 text-[10px] text-zinc-400 leading-relaxed italic">
        注意：应用预设将覆盖当前的启动模板。
      </div>
    </div>
  );
}
