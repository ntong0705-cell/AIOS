'use client';

import React from 'react';
import { DEVTOOLS_STRINGS, LAYOUT_TEMPLATES } from './constants';

interface LayoutModuleProps {
  onApplyTemplate: (template: string) => void;
}

export function LayoutModule({ onApplyTemplate }: LayoutModuleProps) {
  return (
    <div className="p-6 space-y-6 bg-white">
      <div className="flex items-center justify-between text-[11px] font-bold text-zinc-900 border-b border-zinc-100 pb-2">
        {DEVTOOLS_STRINGS.LAYOUT.TITLE}
      </div>

      <div className="grid grid-cols-1 gap-2">
        {LAYOUT_TEMPLATES.map((tpl) => (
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
              {DEVTOOLS_STRINGS.LAYOUT.APPLY}
            </div>
          </button>
        ))}
      </div>

      <div className="p-4 bg-zinc-50 border border-zinc-100 text-[10px] text-zinc-400 leading-relaxed italic">
        {DEVTOOLS_STRINGS.LAYOUT.NOTICE}
      </div>
    </div>
  );
}
