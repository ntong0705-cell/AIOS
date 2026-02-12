import type { IMetabolicImpact } from '@/schemas/tml';
import type { ISession } from '@/schemas/core';
import type { RefRegistry } from '@/services/tml/ref-registry';
import type { LLMContentPart, LLMMessage } from '@/services/kernel/snapshot-inject';
import { injectSnapshot, dehydrateMessages } from '@/services/kernel/snapshot-inject';
import { buildSystemPrompt } from '@/services/kernel/system-prompt';

export type BuildMessagesInput = {
  system?: {
    context?: Record<string, unknown>;
    extraInstruction?: string;
    instructionRole?: 'system' | 'developer';
  };
  history: Array<{ role: 'user' | 'assistant' | 'system' | 'tool'; content: unknown }>;
  current: {
    input: string;
    contentParts?: Array<{ type: string; [key: string]: unknown }>;
  };
  perception?: {
    snapshot?: string;
    include: boolean;
    registry?: RefRegistry;
    session?: ISession;
    metabolicImpact?: IMetabolicImpact;
  };
  maxHistoryMessages: number;
};

export type BuildMessagesOutput = {
  messages: LLMMessage[];
  baseMessages: LLMMessage[];
  dehydratedHistory: LLMMessage[];
  systemMessage: LLMMessage;
};

function normalizeHistory(history: BuildMessagesInput['history']): LLMMessage[] {
  return history.map((msg) => ({
    role: msg.role as LLMMessage['role'],
    content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content),
  }));
}

export function buildLLMMessages(input: BuildMessagesInput): BuildMessagesOutput {
  const instructionRole = input.system?.instructionRole ?? 'system';
  const systemMessage: LLMMessage = {
    role: instructionRole,
    content: buildSystemPrompt(input.system?.context, input.system?.extraInstruction),
  };

  const recentHistory = input.history.slice(-input.maxHistoryMessages);
  const historyToDehydrate = normalizeHistory(recentHistory);
  const dehydratedHistory = dehydrateMessages(historyToDehydrate);

  const baseMessages: LLMMessage[] = [
    systemMessage,
    ...dehydratedHistory,
  ];

  const lastMessage = recentHistory[recentHistory.length - 1];
  const needsCurrentInput = !lastMessage ||
    lastMessage.role !== 'user' ||
    (input.current.contentParts
      ? !Array.isArray(lastMessage.content)
      : (typeof lastMessage.content === 'string' ? lastMessage.content !== input.current.input : true));

  if (needsCurrentInput) {
    if (input.current.contentParts && input.current.contentParts.length > 0) {
      baseMessages.push({ role: 'user', content: input.current.contentParts as LLMContentPart[] });
    } else {
      baseMessages.push({ role: 'user', content: input.current.input });
    }
  }

  const shouldInject = Boolean(input.perception?.include && input.perception?.snapshot);
  const messages = shouldInject
    ? injectSnapshot(
        baseMessages,
        input.perception?.snapshot,
        input.perception?.registry,
        input.perception?.session,
        input.perception?.metabolicImpact,
        'end'
      )
    : baseMessages;

  return {
    messages,
    baseMessages,
    dehydratedHistory,
    systemMessage,
  };
}
