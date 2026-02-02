import type { UIMessage } from 'ai';

export interface Snapshot {
  id: string;
  name: string;
  timestamp: number;
  data: {
    systemPrompt: string;
    messages: UIMessage[];
  };
}

export interface ContextModuleProps {
  messages: UIMessage[];
  setMessages: (messages: UIMessage[]) => void;
  systemPrompt: string;
  setSystemPrompt: (prompt: string) => void;
  onSendMessage: (text: string, role?: string) => void;
  isLoading: boolean;
}
