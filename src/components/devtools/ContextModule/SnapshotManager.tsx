'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { DEVTOOLS_STRINGS } from '../constants';
import type { Snapshot } from './types';
import type { UIMessage } from 'ai';

interface SnapshotManagerProps {
  snapshots: Snapshot[];
  onApply: (systemPrompt: string, messages: UIMessage[]) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function SnapshotManager({
  snapshots,
  onApply,
  onCreate,
  onDelete,
  onClose,
}: SnapshotManagerProps) {
  return (
    <div className="absolute inset-0 z-30 bg-white/95 backdrop-blur-sm p-6 flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-[11px] font-bold text-zinc-900">{DEVTOOLS_STRINGS.CONTEXT.HISTORY_SNAPSHOTS}</h3>
        <button
          onClick={onCreate}
          className="bg-zinc-900 text-white text-[9px] px-3 py-1 font-bold"
        >
          {DEVTOOLS_STRINGS.CONTEXT.CREATE_SNAPSHOT}
        </button>
      </div>
      <div className="flex-1 overflow-auto space-y-2">
        {snapshots.length === 0 && (
          <div className="text-center py-10 text-zinc-300 text-[10px]">
            {DEVTOOLS_STRINGS.CONTEXT.NO_SNAPSHOTS}
          </div>
        )}
        {snapshots.map((snap) => (
          <div
            key={snap.id}
            className="group flex items-center justify-between p-3 bg-zinc-50 border border-zinc-100 hover:border-zinc-400 cursor-pointer"
            onClick={() => onApply(snap.data.systemPrompt, snap.data.messages)}
          >
            <div>
              <div className="text-[10px] font-bold text-zinc-900">
                {snap.name}
              </div>
              <div className="text-[8px] text-zinc-400 mt-0.5">
                {new Date(snap.timestamp).toLocaleString()} ·{' '}
                {Array.isArray(snap.data.messages) ? snap.data.messages.length : 0} 条数据
              </div>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(snap.id);
              }}
              className="opacity-0 group-hover:opacity-100 text-zinc-300 hover:text-red-500"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
      <button
        onClick={onClose}
        className="mt-4 text-[10px] text-zinc-400 font-bold hover:text-zinc-900"
      >
        {DEVTOOLS_STRINGS.CONTEXT.RETURN}
      </button>
    </div>
  );
}
