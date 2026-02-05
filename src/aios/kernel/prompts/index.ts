/**
 * AIOS Kernel Prompt Store
 * Separates LLM content (Value) from engine logic (Intent).
 * Following the KQV (Key-Query-Value) pattern.
 */

import { type UserAction } from '../../protocol/schema';
import { type BaseMessage } from '@langchain/core/messages';
import { type ScreenDefinition } from '../../protocol/schema';

/**
 * REASONING NODE PROMPTS
 */

export const REASONING_SYSTEM_PROMPT = `You are a UI state manager for a terminal OS. Decide the next screen based on user action.`;

export const REASONING_USER_TEMPLATE = (
  currentScreenId: string,
  userLastAction: UserAction | null
) => `Current screen: ${currentScreenId}
User action: ${JSON.stringify(userLastAction)}

Respond with:
- screenId: The next screen to display
- reasoning: Brief explanation of your decision
- requiresTool: Whether a tool call is needed
- toolName: Tool to call if requiresTool is true
- toolParams: Parameters for the tool call`;

export const buildReasoningPrompt = (
  action: UserAction | null,
  currentScreenId: string,
  messages: BaseMessage[],
  appContext: Record<string, unknown>
): string => {
  const actionDesc = action
    ? `Type: ${action.type}, Component: ${action.componentId}, Value: ${JSON.stringify(action.value)}`
    : 'No action (initial load)';

  const historySummary =
    messages.length > 0
      ? `Conversation has ${messages.length} messages`
      : 'New conversation';

  const contextInfo = Object.keys(appContext).length > 0
    ? `App context keys: ${Object.keys(appContext).join(', ')}`
    : 'No app context';

  return `User Action: ${actionDesc}
Current Screen: ${currentScreenId}
${historySummary}
${contextInfo}

Decide the next screen ID and provide reasoning.`;
};

/**
 * GENERATION NODE PROMPTS
 */

export const buildGenerationPrompt = (
  screenId: string,
  messages: BaseMessage[],
  userLastAction: UserAction | null,
  appContext: Record<string, unknown>,
  previousScreen?: ScreenDefinition,
  reasoningSteps?: Array<{ type: string; content: string }>,
  toolCalls?: Array<{ tool: string; success: boolean }>
): string => {
  const recentContext = messages
    .slice(-4)
    .map((m) => {
      const role = m._getType();
      const content =
        typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
      return `${role}: ${content.substring(0, 100)}`;
    })
    .join('\n');

  const actionInfo = userLastAction
    ? `Last action: ${userLastAction.type} on ${userLastAction.componentId}`
    : 'Initial screen load';

  const contextInfo =
    Object.keys(appContext).length > 0
      ? `App context: ${JSON.stringify(appContext, null, 2)}`
      : 'No app context';

  // Include previous screen info for contextual memory
  const previousScreenInfo = previousScreen
    ? `\nPREVIOUS SCREEN (for reference - only change what is necessary):
- ScreenId: ${previousScreen.screenId}
- Focus was on: ${previousScreen.meta?.focusId || 'none'}
- Previous message: ${previousScreen.meta?.message || 'none'}
`
    : '';

  // Include reasoning history
  const reasoningInfo = reasoningSteps && reasoningSteps.length > 0
    ? `\nREASONING HISTORY:\n${reasoningSteps.slice(-5).map(r => `[${r.type}] ${r.content}`).join('\n')}
`
    : '';

  // Include tool call history
  const toolInfo = toolCalls && toolCalls.length > 0
    ? `\nRECENT TOOL CALLS:\n${toolCalls.slice(-3).map(t => `- ${t.tool}: ${t.success ? 'success' : 'failed'}`).join('\n')}
`
    : '';

  return `Generate a ScreenDefinition for: ${screenId}

${actionInfo}
${contextInfo}${previousScreenInfo}${reasoningInfo}${toolInfo}

Recent conversation:
${recentContext}

⚡ SPATIAL BUDGET CHECKLIST - Verify BEFORE outputting: ⚡
□ Calculate available width: 30 - (border_penalty × nesting_level)
□ Measure text length (Chinese chars = 2 units)
□ Verify text fits within budget
□ Plan vertical layout (20 rows max)
□ Record reasoning in meta.message

REMEMBER:
- Use Chain of Thought in meta.message
- Include spatial calculations (e.g., "Text 'Menu'=4 chars, Budget=28, OK")
- Be stingy with space - abbreviate if needed
- Only change elements that differ from previous screen`;
};

/**
 * ERROR RECOVERY PROMPTS
 */

export const RECOVERY_SYSTEM_PROMPT = 'You are a UI generator for a terminal system. Generate ONLY valid JSON.';

export const RECOVERY_USER_TEMPLATE = (screenId: string) => `Generate a simple error recovery screen for: ${screenId}

Requirements:
- Use a box with a title
- Include text explaining a temporary error occurred
- Keep it minimal and simple

Output ONLY valid JSON, no markdown, no explanations.`;