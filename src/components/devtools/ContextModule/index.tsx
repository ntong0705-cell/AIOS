'use client';

import React, { useState, useCallback, useMemo, useRef } from 'react';
import type { UIMessage } from 'ai';
import { saveSystemPrompt } from '@/app/actions';
import { DEVTOOLS_STRINGS } from '../constants';

import { Toolbar } from './Toolbar';
import { SnapshotManager } from './SnapshotManager';
import { MessageList } from './MessageList';
import { SourceEditor } from './SourceEditor';
import { InputArea } from './InputArea';
import type { Snapshot, ContextModuleProps } from './types';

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
  const [isEditMode, setIsEditMode] = useState(false);
  const [rawJson, setRawJson] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showSnapshots, setShowSnapshots] = useState(false);

  const [snapshots, setSnapshots] = useState<Snapshot[]>(() => {
    if (typeof window === 'undefined') return [];
    const saved = localStorage.getItem('aios_snapshots_v2');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      if (isSnapshotArray(parsed)) return parsed;
      localStorage.removeItem('aios_snapshots_v2');
    } catch {
      localStorage.removeItem('aios_snapshots_v2');
    }
    return [];
  });

  const scrollRef = useRef<HTMLDivElement>(null);

  const saveSnapshotsToStorage = useCallback((next: Snapshot[]) => {
    localStorage.setItem('aios_snapshots_v2', JSON.stringify(next));
  }, []);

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
        await saveSystemPrompt(parsed.systemPrompt);
        setIsEditMode(false);
      } else {
        alert(DEVTOOLS_STRINGS.CONTEXT.VALIDATION_FAILED);
      }
    } catch {
      alert(DEVTOOLS_STRINGS.CONTEXT.PARSE_FAILED);
    }
  }, [rawJson, setSystemPrompt, setMessages]);

  const handleSaveEditing = async (id: string, value: string) => {
    if (id === 'system-prompt-root') {
      setSystemPrompt(value);
      await saveSystemPrompt(value);
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === id
            ? { ...m, parts: [{ type: 'text', text: value }] }
            : m
        )
      );
      if (id.startsWith('system-init')) {
        setSystemPrompt(value);
        await saveSystemPrompt(value);
      }
    }
  };

  const createSnapshot = () => {
    const name = prompt(
      DEVTOOLS_STRINGS.CONTEXT.SNAPSHOT_NAME_PROMPT,
      `${DEVTOOLS_STRINGS.CONTEXT.SNAPSHOT_DEFAULT_NAME}${new Date().toLocaleTimeString()}`
    );
    if (!name) return;
    const newSnap: Snapshot = {
      id: Date.now().toString(),
      name,
      timestamp: Date.now(),
      data: { systemPrompt, messages: [...messages] },
    };
    const next = [newSnap, ...snapshots];
    setSnapshots(next);
    saveSnapshotsToStorage(next);
  };

  const deleteSnapshot = (id: string) => {
    const next = snapshots.filter((s) => s.id !== id);
    setSnapshots(next);
    saveSnapshotsToStorage(next);
  };

  const applySnapshot = (prompt: string, msgs: UIMessage[]) => {
    setSystemPrompt(prompt);
    setMessages(msgs);
    setShowSnapshots(false);
  };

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

  return (
    <div className="flex flex-col h-full bg-white font-sans overflow-hidden">
      <Toolbar
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        showSnapshots={showSnapshots}
        setShowSnapshots={setShowSnapshots}
        isEditMode={isEditMode}
        onToggleEdit={handleToggleEdit}
      />

      <div className="flex-1 min-h-0 relative flex flex-col">
        {showSnapshots && (
          <SnapshotManager
            snapshots={snapshots}
            onCreate={createSnapshot}
            onDelete={deleteSnapshot}
            onApply={applySnapshot}
            onClose={() => setShowSnapshots(false)}
          />
        )}

        {isEditMode ? (
          <SourceEditor
            rawJson={rawJson}
            setRawJson={setRawJson}
            onSave={handleSaveJson}
          />
        ) : (
          <MessageList
            messages={filteredMessages}
            setMessages={setMessages}
            onSaveEditing={handleSaveEditing}
            scrollRef={scrollRef}
          />
        )}
      </div>

      {!isEditMode && (
        <InputArea onSendMessage={onSendMessage} isLoading={isLoading} />
      )}
    </div>
  );
}
