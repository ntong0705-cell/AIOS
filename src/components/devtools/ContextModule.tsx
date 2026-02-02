'use client';

import React, {
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
} from 'react';
import { ChatMessage } from '@/components/ChatMessage';
import TextareaAutosize from 'react-textarea-autosize';
import type { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import {
  Search,
  Trash2,
  Copy,
  User,
  ShieldAlert,
  Send,
  Save,
  RotateCcw,
  Edit3,
  ChevronDown,
  ChevronUp,
  Download,
  Anchor,
  X,
} from 'lucide-react';

interface ContextModuleProps {
  messages: UIMessage[];
  setMessages: (messages: UIMessage[]) => void;
  onSendMessage: (text: string, role?: string) => void;
  isLoading: boolean;
}

interface Snapshot {
  id: string;
  name: string;
  timestamp: number;
  data: UIMessage[];
}

export function ContextModule({
  messages,
  setMessages,
  onSendMessage,
  isLoading,
}: ContextModuleProps) {
  const [inputValue, setInputValue] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);
  const [rawJson, setRawJson] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [injectRole, setInjectRole] = useState<'user' | 'system'>('user');

  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBuffer, setEditBuffer] = useState('');
  const [showSnapshots, setShowSnapshots] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('aios_snapshots');
    if (saved) setSnapshots(JSON.parse(saved));
  }, []);

  const saveSnapshots = (newSnaps: Snapshot[]) => {
    setSnapshots(newSnaps);
    localStorage.setItem('aios_snapshots', JSON.stringify(newSnaps));
  };

  const filteredMessages = useMemo(() => {
    if (!searchTerm.trim()) return messages;
    return messages.filter((msg) =>
      msg.parts.some(
        (p) =>
          p.type === 'text' &&
          p.text.toLowerCase().includes(searchTerm.toLowerCase())
      )
    );
  }, [messages, searchTerm]);

  const handleToggleEdit = useCallback(() => {
    if (!isEditMode) {
      setRawJson(JSON.stringify(messages, null, 2));
    }
    setIsEditMode(!isEditMode);
  }, [isEditMode, messages]);

  const handleSaveJson = useCallback(() => {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        setMessages(parsed);
        setIsEditMode(false);
      }
    } catch (e) {
      alert('格式校验失败');
    }
  }, [rawJson, setMessages]);

  const createSnapshot = () => {
    const name = prompt('快照命名:', `存档_${new Date().toLocaleTimeString()}`);
    if (!name) return;
    const newSnap: Snapshot = {
      id: Date.now().toString(),
      name,
      timestamp: Date.now(),
      data: [...messages],
    };
    saveSnapshots([newSnap, ...snapshots]);
  };

  return (
    <div className="flex flex-col h-full bg-white font-sans overflow-hidden">
      {/* 工具栏 */}
      <div className="px-4 py-2 border-b border-zinc-100 flex items-center justify-between shrink-0 gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-zinc-300" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="搜索..."
            className="w-full bg-zinc-50 border-none pl-7 pr-2 py-1 text-[10px] focus:ring-0 focus:bg-zinc-100 rounded-sm"
          />
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowSnapshots(!showSnapshots)}
            className={cn(
              'p-1.5',
              showSnapshots
                ? 'text-zinc-900 bg-zinc-50'
                : 'text-zinc-300 hover:text-zinc-900'
            )}
          >
            <Save className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-3 bg-zinc-100 mx-1" />
          <button
            onClick={handleToggleEdit}
            className={cn(
              'text-[9px] font-bold px-2 py-1 border transition-all',
              isEditMode
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'text-zinc-400 border-zinc-200 hover:border-zinc-400'
            )}
          >
            {isEditMode ? '完成' : '源码'}
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 relative flex flex-col">
        {/* 快照管理 */}
        {showSnapshots && (
          <div className="absolute inset-0 z-30 bg-white/95 backdrop-blur-sm p-6 flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-[11px] font-bold text-zinc-900">历史快照</h3>
              <button
                onClick={createSnapshot}
                className="bg-zinc-900 text-white text-[9px] px-3 py-1 font-bold"
              >
                创建
              </button>
            </div>
            <div className="flex-1 overflow-auto space-y-2">
              {snapshots.length === 0 && (
                <div className="text-center py-10 text-zinc-300 text-[10px]">
                  尚无存档
                </div>
              )}
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="group flex items-center justify-between p-3 bg-zinc-50 border border-zinc-100 hover:border-zinc-400 cursor-pointer"
                  onClick={() => {
                    setMessages(snap.data);
                    setShowSnapshots(false);
                  }}
                >
                  <div>
                    <div className="text-[10px] font-bold text-zinc-900">
                      {snap.name}
                    </div>
                    <div className="text-[8px] text-zinc-400 mt-0.5">
                      {new Date(snap.timestamp).toLocaleString()} ·{' '}
                      {snap.data.length} 条数据
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      saveSnapshots(snapshots.filter((s) => s.id !== snap.id));
                    }}
                    className="opacity-0 group-hover:opacity-100 text-zinc-300 hover:text-red-500"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={() => setShowSnapshots(false)}
              className="mt-4 text-[10px] text-zinc-400 font-bold hover:text-zinc-900"
            >
              返回
            </button>
          </div>
        )}

        {isEditMode ? (
          <div className="flex-1 flex flex-col bg-zinc-50">
            <textarea
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              className="flex-1 w-full bg-zinc-50 text-zinc-600 font-mono text-[10px] p-6 border-none focus:outline-none resize-none leading-relaxed"
              spellCheck={false}
            />
            <div className="p-4 border-t border-zinc-100 bg-white text-right">
              <button
                onClick={handleSaveJson}
                className="bg-zinc-900 text-white font-bold px-6 py-2 text-[10px] hover:bg-zinc-800"
              >
                保存修改
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col relative min-h-0">
            <div
              ref={scrollRef}
              className="flex-1 overflow-auto divide-y divide-zinc-50"
            >
              {filteredMessages.map((msg) => (
                <div key={msg.id} className="group relative">
                  <div
                    className={cn(
                      'absolute left-0 top-0 bottom-0 w-[2px]',
                      msg.role === 'user'
                        ? 'bg-blue-400'
                        : msg.role === 'assistant'
                          ? 'bg-zinc-900'
                          : 'bg-red-200'
                    )}
                  />
                  <ChatMessage
                    message={msg}
                    className={cn(msg.role === 'system' && 'bg-zinc-50/50')}
                  />
                  <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 flex items-center gap-1 bg-white/80 backdrop-blur p-1 border border-zinc-100 shadow-sm">
                    <button
                      onClick={() =>
                        navigator.clipboard.writeText(JSON.stringify(msg.parts))
                      }
                      className="p-1 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-900"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() =>
                        setMessages(messages.filter((m) => m.id !== msg.id))
                      }
                      className="p-1 hover:bg-red-50 text-zinc-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="h-20" />
            </div>
          </div>
        )}
      </div>

      {!isEditMode && (
        <div className="p-4 border-t border-zinc-200 bg-white shrink-0 space-y-3">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setInjectRole('user')}
              className={cn(
                'flex items-center gap-1.5 text-[9px] font-bold px-2 py-0.5 border',
                injectRole === 'user'
                  ? 'bg-blue-50 text-blue-600 border-blue-200'
                  : 'bg-white text-zinc-300 border-zinc-100'
              )}
            >
              用户端
            </button>
            <button
              onClick={() => setInjectRole('system')}
              className={cn(
                'flex items-center gap-1.5 text-[9px] font-bold px-2 py-0.5 border',
                injectRole === 'system'
                  ? 'bg-red-50 text-red-600 border-red-200'
                  : 'bg-white text-zinc-300 border-zinc-100'
              )}
            >
              内核端
            </button>
          </div>
          <div className="relative">
            <TextareaAutosize
              className="w-full min-h-[44px] bg-zinc-50 border border-zinc-200 p-3 text-[11px] font-mono outline-none focus:border-zinc-900 transition-all resize-none pr-12"
              placeholder={
                injectRole === 'user' ? '模拟输入...' : '内核干预...'
              }
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSendMessage(inputValue, injectRole);
                  setInputValue('');
                }
              }}
              disabled={isLoading}
            />
            <button
              onClick={() => {
                onSendMessage(inputValue, injectRole);
                setInputValue('');
              }}
              disabled={isLoading || !inputValue.trim()}
              className={cn(
                'absolute bottom-2 right-2 p-1.5',
                injectRole === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'bg-red-600 text-white',
                (isLoading || !inputValue.trim()) && 'opacity-20'
              )}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
