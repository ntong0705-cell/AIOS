'use client';

import React from 'react';
import { MessageSquare, Layout as LayoutIcon, Code, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEVTOOLS_TABS } from '../constants';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export function Sidebar({ activeTab, setActiveTab }: SidebarProps) {
  return (
    <div className="w-12 bg-zinc-50 border-r border-zinc-200 flex flex-col items-center py-6 shrink-0 gap-6">
      <TabIcon
        active={activeTab === DEVTOOLS_TABS.CONTEXT}
        onClick={() => setActiveTab(DEVTOOLS_TABS.CONTEXT)}
        icon={<MessageSquare className="w-4 h-4" />}
      />
      <TabIcon
        active={activeTab === DEVTOOLS_TABS.LAYOUT}
        onClick={() => setActiveTab(DEVTOOLS_TABS.LAYOUT)}
        icon={<LayoutIcon className="w-4 h-4" />}
      />
      <TabIcon
        active={activeTab === DEVTOOLS_TABS.PAYLOAD}
        onClick={() => setActiveTab(DEVTOOLS_TABS.PAYLOAD)}
        icon={<Code className="w-4 h-4" />}
      />
      <div className="mt-auto">
        <TabIcon
          active={activeTab === DEVTOOLS_TABS.ENV}
          onClick={() => setActiveTab(DEVTOOLS_TABS.ENV)}
          icon={<Settings className="w-4 h-4" />}
        />
      </div>
    </div>
  );
}

function TabIcon({
  active,
  icon,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'p-2 transition-all relative',
        active ? 'text-zinc-900' : 'text-zinc-300 hover:text-zinc-500'
      )}
    >
      {icon}
      {active && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-4 bg-zinc-900" />
      )}
    </button>
  );
}
