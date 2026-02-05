'use client';

interface SystemStatusProps {
  isLoading: boolean;
}

/**
 * System status indicator component
 */
export function SystemStatus({ isLoading }: SystemStatusProps) {
  return (
    <div className="flex items-center gap-2">
      <div
        className={`size-2 rounded-full ${
          isLoading ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'
        }`}
      />
      <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
        {isLoading ? 'PROCESSING' : 'ONLINE'}
      </span>
    </div>
  );
}
