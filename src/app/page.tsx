"use client";

import { useState } from "react";
import { TerminalScreen, Coordinate } from "@/components/terminal-screen";
import { DevCard } from "@/components/dev-card";
import { SYSTEM_DASHBOARD } from "@/lib/data/ascii-ui";
import { SYSTEM_MONITOR_DATA } from "@/lib/data/system-messages";

export default function Home() {
  const [cursorPos, setCursorPos] = useState<Coordinate | null>(null);

  const { title, labels, values } = SYSTEM_MONITOR_DATA;

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-100 p-8 overflow-x-hidden">
      <div className="relative">
        {/* Screen centered */}
        <TerminalScreen
          content={SYSTEM_DASHBOARD}
          width={30}
          height={20}
          onSelectionChange={setCursorPos}
        />

        {/* DevCard positioned absolutely on the right */}
        <div className="absolute left-full top-0 ml-8">
          <DevCard title={title} className="w-[25ch]">
            <div className="flex justify-between">
              <span>{labels.status}</span>
              <span className={values.statusClassName}>{values.status}</span>
            </div>
            <div className="flex justify-between">
              <span>{labels.latency}</span>
              <span>{values.latency}</span>
            </div>
            <div className="flex justify-between">
              <span>{labels.memory}</span>
              <span>{values.memory}</span>
            </div>
            <div className="flex justify-between border-t border-dashed border-zinc-300 pt-2 mt-2">
              <span>{labels.cursor}</span>
              <span className="font-bold">
                {cursorPos ? `(${cursorPos.r + 1},${cursorPos.c + 1})` : values.cursorReady}
              </span>
            </div>
            <div className="mt-4 border-t border-dashed border-zinc-300 pt-2">
              <p className="opacity-50 text-[10px]">{labels.build} {values.build}</p>
            </div>
          </DevCard>
        </div>
      </div>
    </div>
  );
}
