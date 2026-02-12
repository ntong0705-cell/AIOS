import { TML_SYSTEM_PROMPT } from '@/services/prompts/tml-system';

export function buildSystemPrompt(
  context?: Record<string, unknown>,
  extraInstruction?: string
): string {
  if (!context || Object.keys(context).length === 0) {
    return extraInstruction
      ? `${TML_SYSTEM_PROMPT}\n\n${extraInstruction}`
      : TML_SYSTEM_PROMPT;
  }

  // Filter out frequently changing fields for prefix caching
  const staticContext = { ...context };
  delete staticContext.turnCount;
  delete staticContext.lastUpdated;

  if (Object.keys(staticContext).length === 0) {
    return extraInstruction
      ? `${TML_SYSTEM_PROMPT}\n\n${extraInstruction}`
      : TML_SYSTEM_PROMPT;
  }

  const base = `${TML_SYSTEM_PROMPT}\n\n## System Context\n${JSON.stringify(staticContext, null, 2)}`;
  return extraInstruction ? `${base}\n\n${extraInstruction}` : base;
}
