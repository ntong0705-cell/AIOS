'use client';

interface LogEntryProps {
  timestamp: string;
  message: string;
}

/**
 * Log entry component with timestamp
 */
export function LogEntry({ timestamp, message }: LogEntryProps) {
  const isSystem = message.startsWith('System:');
  const isError = message.startsWith('Error:');
  const isCoT = message.startsWith('🧠 CoT:');

  return (
    <div className="flex gap-2 py-1 font-mono text-xs">
      <span className="shrink-0 text-muted-foreground">[{timestamp}]</span>
      <span
        className={
          isError
            ? 'text-destructive'
            : isSystem
              ? 'text-primary'
              : isCoT
                ? 'text-amber-500'
                : 'text-foreground'
        }
      >
        {message}
      </span>
    </div>
  );
}
