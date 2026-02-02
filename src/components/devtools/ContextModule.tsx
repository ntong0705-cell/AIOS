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
import { saveSystemPrompt } from '@/app/actions';
import {
  Search,
  Trash2,
  Copy,
  Send,
  Save,
  Pencil,
  Check,
  X,
  RefreshCw,
} from 'lucide-react';

interface ContextModuleProps {
  messages: UIMessage[];
  setMessages: (messages: UIMessage[]) => void;
  systemPrompt: string;
  setSystemPrompt: (prompt: string) => void;
  onSendMessage: (text: string, role?: string) => void;
  isLoading: boolean;
}

interface Snapshot {
  id: string;
  name: string;
  timestamp: number;
  data: {
    systemPrompt: string;
    messages: UIMessage[];
  };
}

const isMessageArray = (value: unknown): value is UIMessage[] => {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof (item as UIMessage).id === 'string' &&
      typeof (item as UIMessage).role === 'string' &&
      Array.isArray((item as UIMessage).parts)
  );
};

const isSnapshotArray = (value: unknown): value is Snapshot[] => {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof (item as Snapshot).id === 'string' &&
      typeof (item as Snapshot).name === 'string' &&
      typeof (item as Snapshot).timestamp === 'number' &&
      item.data &&
      typeof item.data.systemPrompt === 'string' &&
      isMessageArray(item.data.messages)
  );
};

export function ContextModule({
  messages,
  setMessages,
  systemPrompt,
  setSystemPrompt,
  onSendMessage,
  isLoading,
}: ContextModuleProps) {
  const [inputValue, setInputValue] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);
  const [rawJson, setRawJson] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // 原地编辑状态
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [showSnapshots, setShowSnapshots] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('aios_snapshots_v2'); // Use v2 for new schema
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved);
      if (isSnapshotArray(parsed)) {
        setSnapshots(parsed);
      } else {
        localStorage.removeItem('aios_snapshots_v2');
      }
    } catch {
      localStorage.removeItem('aios_snapshots_v2');
    }
  }, []);

  const saveSnapshots = useCallback(
    (next: Snapshot[] | ((prev: Snapshot[]) => Snapshot[])) => {
      setSnapshots((prev) => {
        const newSnaps = typeof next === 'function' ? next(prev) : next;
        localStorage.setItem('aios_snapshots_v2', JSON.stringify(newSnaps));
        return newSnaps;
      });
    },
    []
  );

  const filteredMessages = useMemo(() => {
    const msgs = Array.isArray(messages) ? messages : [];
    if (!searchTerm.trim()) return msgs;
    return msgs.filter((msg) =>
      msg.parts.some(
        (p) =>
          p.type === 'text' &&
          p.text.toLowerCase().includes(searchTerm.toLowerCase())
      )
    );
  }, [messages, searchTerm]);

  const handleToggleEdit = useCallback(() => {
    if (!isEditMode) {
      setRawJson(JSON.stringify({ systemPrompt, messages }, null, 2));
    }
    setIsEditMode(!isEditMode);
  }, [isEditMode, systemPrompt, messages]);

  const handleSaveJson = useCallback(async () => {
    try {
      const parsed = JSON.parse(rawJson);
      if (typeof parsed.systemPrompt === 'string' && isMessageArray(parsed.messages)) {
        setSystemPrompt(parsed.systemPrompt);
        setMessages(parsed.messages);
        
        // 同步到代码文件
        await saveSystemPrompt(parsed.systemPrompt);
        
        setIsEditMode(false);
      } else {
        alert('格式校验失败: 必须包含 systemPrompt (string) 和 messages (array)');
      }
    } catch (e) {
      alert('JSON 解析失败');
    }
  }, [rawJson, setSystemPrompt, setMessages]);

  const startEditing = (id: string, initialValue: string) => {
    setEditingId(id);
    setEditValue(initialValue);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditValue('');
  };

  const saveEditing = async (id: string) => {
    if (id === 'system-prompt-root') {
      setSystemPrompt(editValue);
      await saveSystemPrompt(editValue);
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === id
            ? { ...m, parts: [{ type: 'text', text: editValue }] }
            : m
        )
      );
      
      // If we're editing the initial system message, also update the systemPrompt state and sync to file
      if (id.startsWith('system-init')) {
        setSystemPrompt(editValue);
        await saveSystemPrompt(editValue);
      }
    }
    setEditingId(null);
    setEditValue('');
  };

  const createSnapshot = () => {
    const name = prompt('快照命名:', `存档_${new Date().toLocaleTimeString()}`);
    if (!name) return;
    const newSnap: Snapshot = {
      id: Date.now().toString(),
      name,
      timestamp: Date.now(),
      data: {
        systemPrompt,
        messages: [...messages],
      },
    };
    saveSnapshots((prev) => [newSnap, ...prev]);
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
                    setSystemPrompt(snap.data.systemPrompt);
                    setMessages(snap.data.messages);
                    setShowSnapshots(false);
                  }}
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
                      saveSnapshots((prev) =>
                        prev.filter((s) => s.id !== snap.id)
                      );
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
                  {editingId === msg.id ? (
                    <div className="p-4 space-y-2">
                      <TextareaAutosize
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        className="w-full bg-zinc-50 border border-zinc-200 p-2 text-[10px] font-mono focus:outline-none focus:border-zinc-900"
                      />
                      <div className="flex justify-end gap-1">
                        <button onClick={cancelEditing} className="p-1 text-zinc-400 hover:text-zinc-900">
                          <X className="w-3 h-3" />
                        </button>
                        <button onClick={async () => await saveEditing(msg.id)} className="p-1 text-emerald-500 hover:text-emerald-700">
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ChatMessage
                      message={msg}
                      className={cn(msg.role === 'system' && 'bg-zinc-50/50')}
                    />
                  )}
                  
                  {!editingId && (
                    <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 flex items-center gap-1 bg-white/80 backdrop-blur p-1 border border-zinc-100 shadow-sm">
                      <button
                        onClick={() => {
                          const text = msg.parts.find(p => p.type === 'text')?.text || '';
                          startEditing(msg.id, text);
                        }}
                        className="p-1 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-900"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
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
                          setMessages((prev) => prev.filter((m) => m.id !== msg.id))
                        }
                        className="p-1 hover:bg-red-50 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
              <div className="h-20" />
            </div>
          </div>
        )}
      </div>

      {!isEditMode && (
        <div className="p-4 border-t border-zinc-100 bg-white shrink-0">
          <div className="relative">
            <TextareaAutosize
              className="w-full min-h-[40px] bg-zinc-50 border border-zinc-100 p-3 text-[11px] font-mono outline-none focus:border-zinc-300 transition-all resize-none pr-12"
              placeholder="输入指令..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSendMessage(inputValue.trim(), 'user');
                  setInputValue('');
                }
              }}
              disabled={isLoading}
            />
            <button
              onClick={() => {
                onSendMessage(inputValue.trim(), 'user');
                setInputValue('');
              }}
              disabled={isLoading || !inputValue.trim()}
              className={cn(
                'absolute bottom-2 right-2 p-1.5 bg-zinc-900 text-white transition-opacity',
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
