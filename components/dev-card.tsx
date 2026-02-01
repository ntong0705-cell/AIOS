import React from "react";
import { cn } from "@/lib/utils";
import { TERMINAL_FONT_FAMILY } from "@/lib/constants";

interface DevCardProps {
  className?: string;
  title?: string;
  children?: React.ReactNode;
}

export function DevCard({ className, title = "DevTools", children }: DevCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col border-2 border-zinc-300 bg-white text-zinc-600 font-mono text-xs shadow-sm",
        className
      )}
      style={{
        fontFamily: TERMINAL_FONT_FAMILY,
      }}
    >
      <div className="flex h-8 items-center justify-between border-b-2 border-zinc-300 bg-zinc-50 px-3">
        <span className="font-bold uppercase tracking-wider">{title}</span>
        <div className="h-2 w-2 rounded-full bg-zinc-300" />
      </div>
      <div className="p-4 flex flex-col gap-2">
        {children}
      </div>
    </div>
  );
}
