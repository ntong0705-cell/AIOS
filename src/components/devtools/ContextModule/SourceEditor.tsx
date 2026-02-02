'use client';

import React from 'react';
import { DEVTOOLS_STRINGS } from '../constants';

interface SourceEditorProps {
  rawJson: string;
  setRawJson: (json: string) => void;
  onSave: () => Promise<void>;
}

export function SourceEditor({
  rawJson,
  setRawJson,
  onSave,
}: SourceEditorProps) {
  return (
    <div className="flex-1 flex flex-col bg-zinc-50">
      <textarea
        value={rawJson}
        onChange={(e) => setRawJson(e.target.value)}
        className="flex-1 w-full bg-zinc-50 text-zinc-600 font-mono text-[10px] p-6 border-none focus:outline-none resize-none leading-relaxed"
        spellCheck={false}
      />
      <div className="p-4 border-t border-zinc-100 bg-white text-right">
        <button
          onClick={onSave}
          className="bg-zinc-900 text-white font-bold px-6 py-2 text-[10px] hover:bg-zinc-800"
        >
          {DEVTOOLS_STRINGS.CONTEXT.SAVE_CHANGES}
        </button>
      </div>
    </div>
  );
}
