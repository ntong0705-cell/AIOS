/**
 * AIOS Kernel Graph Nodes
 * LangGraph nodes for reasoning, tool execution, and screen generation.
 * Implements KQV architecture with proper separation of concerns.
 */

import type { AIOSState } from './state';
import {
  ScreenSchema,
  type ScreenDefinition,
  type UserAction,
} from '../protocol/schema';
import type { LLMProvider, ProviderConfig } from './providers';
import { VercelAIProvider } from './providers';
import { logger } from '../bridge/logger';
import {
  HumanMessage,
  AIMessage,
  ToolMessage,
  type BaseMessage,
} from '@langchain/core/messages';
import { z } from 'zod';
import { ERROR_SCREEN, addReasoningStep, recordToolCall, setError } from './state';
import type { AIOSTool, ToolContext } from './tools';
import { globalToolRegistry } from './tools';

import {
  REASONING_SYSTEM_PROMPT,
  REASONING_USER_TEMPLATE,
  RECOVERY_SYSTEM_PROMPT,
  RECOVERY_USER_TEMPLATE,
  buildReasoningPrompt,
  buildGenerationPrompt,
} from './prompts';

import type { RunnableConfig } from '@langchain/core/runnables';

/**
 * Node context passed during graph execution via configurable
 */
export interface NodeContext {
  llmProvider: LLMProvider;
  systemPrompt: string;
  availableTools?: AIOSTool[];
}

// Decision schema for reasoning node
const DecisionSchema = z.object({
  screenId: z.string().describe('The next screen to display'),
  reasoning: z
    .string()
    .optional()
    .describe('Brief explanation of the decision'),
  requiresTool: z
    .boolean()
    .optional()
    .describe('Whether a tool call is needed'),
  toolName: z
    .string()
    .optional()
    .describe('Tool to call if requiresTool is true'),
  toolParams: z
    .record(z.string(), z.any())
    .optional()
    .describe('Parameters for the tool call'),
});

/**
 * Reasoning Node
 * Analyzes user action and decides next screen state
 * Pure reasoning - no side effects
 */
export async function reasoningNode(
  state: AIOSState,
  config: RunnableConfig
): Promise<Partial<AIOSState>> {
  const context = config.configurable as NodeContext;
  
  logger.debug('Running reasoning node', {
    action: state.userLastAction,
    screenId: state.currentScreenId,
  });

  const { userLastAction, messages, currentScreenId, context: appContext } = state;

  addReasoningStep(state, 'intent', `Processing user action: ${userLastAction?.type || 'initial'}`);

  const reasoningPrompt = buildReasoningPrompt(
    userLastAction,
    currentScreenId,
    messages,
    appContext
  );

  const newMessages: BaseMessage[] = [
    new HumanMessage(
      `User Action: ${userLastAction?.type || 'none'} on ${userLastAction?.componentId || 'none'}${
        userLastAction?.value ? ` (value: ${JSON.stringify(userLastAction.value)})` : ''
      }`
    ),
  ];

  try {
    const result = await context.llmProvider.generateStructured(
      REASONING_SYSTEM_PROMPT,
      REASONING_USER_TEMPLATE(currentScreenId, userLastAction),
      DecisionSchema
    );

    const decision = result.object;

    addReasoningStep(state, 'plan', `Decision: ${decision.screenId} - ${decision.reasoning}`);

    logger.info('Reasoning complete', {
      from: currentScreenId,
      to: decision.screenId,
      reasoning: decision.reasoning,
      requiresTool: decision.requiresTool,
    });

    newMessages.push(
      new AIMessage(
        `Decision: Navigate to ${decision.screenId}. ${decision.reasoning || ''}`
      )
    );

    // If tool is required, store it in context for tool node
    if (decision.requiresTool && decision.toolName) {
      return {
        currentScreenId: decision.screenId,
        messages: newMessages,
        context: {
          ...appContext,
          _pendingTool: {
            name: decision.toolName,
            params: decision.toolParams || {},
          },
        },
      };
    }

    return {
      currentScreenId: decision.screenId,
      messages: newMessages,
    };
  } catch (error) {
    logger.error('Reasoning node failed:', error);

    setError(state, 'REASONING_FAILED', error instanceof Error ? error.message : 'Unknown error');

    return {
      messages: [
        ...state.messages,
        new AIMessage('Error in reasoning. Staying on current screen.')
      ],
    };
  }
}

/**
 * Tool Execution Node
 * Executes tools based on reasoning node decisions
 * Side effects contained to tool execution
 */
export async function toolNode(
  state: AIOSState,
  config: RunnableConfig
): Promise<Partial<AIOSState>> {
  const context = config.configurable as NodeContext;
  logger.debug('Running tool node', { screenId: state.currentScreenId });

  const pendingTool = state.context._pendingTool as
    | { name: string; params: Record<string, unknown> }
    | undefined;

  if (!pendingTool) {
    logger.debug('No pending tool call, skipping tool node');
    return {};
  }

  const tool = context.availableTools?.find((t) => t.name === pendingTool.name)
    || globalToolRegistry.get(pendingTool.name);

  if (!tool) {
    logger.warn(`Tool not found: ${pendingTool.name}`);
    recordToolCall(state, pendingTool.name, pendingTool.params, null, false);

    const { _pendingTool, ...restContext } = state.context;

    return {
      messages: [
        ...state.messages,
        new AIMessage(`Tool '${pendingTool.name}' not found.`),
      ],
      context: restContext,
    };
  }

  try {
    const toolContext: ToolContext = {
      screenId: state.currentScreenId,
      appContext: state.context,
    };

    const result = await tool.execute(pendingTool.params, toolContext);

    recordToolCall(state, tool.name, pendingTool.params, result, result.success);

    addReasoningStep(
      state,
      'observation',
      `Tool ${tool.name} executed: ${result.message}`
    );

    const { _pendingTool, ...restContext } = state.context;

    logger.info('Tool executed', {
      tool: tool.name,
      success: result.success,
    });

    return {
      messages: [
        ...state.messages,
        new ToolMessage({
          content: result.message,
          tool_call_id: tool.name,
        }),
      ],
      context: {
        ...restContext,
        [`_toolResult_${tool.name}`]: result,
      },
    };
  } catch (error) {
    logger.error('Tool execution failed:', error);

    recordToolCall(
      state,
      tool.name,
      pendingTool.params,
      error instanceof Error ? error.message : 'Unknown error',
      false
    );

    const { _pendingTool, ...restContext } = state.context;

    return {
      messages: [
        ...state.messages,
        new AIMessage(`Tool '${tool.name}' execution failed.`),
      ],
      context: restContext,
    };
  }
}

/**
 * Generation Node
 * Generates ScreenDefinition JSON using LLM with spatial awareness
 * Pure generation - no side effects
 */
export async function generationNode(
  state: AIOSState,
  config: RunnableConfig
): Promise<Partial<AIOSState>> {
  const context = config.configurable as NodeContext;
  logger.debug('Running generation node', { screenId: state.currentScreenId });

  const {
    currentScreenId,
    messages,
    userLastAction,
    context: appContext,
    screenData: previousScreen,
    reasoningSteps,
    toolCalls,
  } = state;

  const userPrompt = buildGenerationPrompt(
    currentScreenId,
    messages,
    userLastAction,
    appContext,
    previousScreen,
    reasoningSteps,
    toolCalls
  );

  try {
    const result = await context.llmProvider.generateStructured(
      context.systemPrompt,
      userPrompt,
      ScreenSchema
    );

    const screenData = result.object;

    const hasSpatialReasoning =
      screenData.meta?.message?.includes('[CoT]') ||
      screenData.meta?.message?.includes('Budget') ||
      screenData.meta?.message?.includes('chars');

    if (!hasSpatialReasoning) {
      logger.warn('Generated screen lacks spatial reasoning in meta.message', {
        screenId: screenData.screenId,
        message: screenData.meta?.message,
      });
    }

    addReasoningStep(state, 'reflection', `Screen generated: ${screenData.screenId}`);

    logger.debug('Screen generated', {
      screenId: screenData.screenId,
      hasFocus: !!screenData.meta?.focusId,
      hasSpatialReasoning,
    });

    return {
      screenData,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const isParseError =
      errorMessage.toLowerCase().includes('parse') ||
      errorMessage.toLowerCase().includes('no object generated');

    logger.error('Generation node failed:', {
      error: errorMessage,
      isParseError,
      screenId: currentScreenId,
      // Log raw response if available
      rawResponse: (error as any)?.rawResponse?.substring?.(0, 1000),
    });

    // Set error state with parse error flag
    setError(
      state,
      isParseError ? 'PARSE_ERROR' : 'GENERATION_FAILED',
      errorMessage,
      isParseError // Mark parse errors as recoverable
    );

    // Return error screen on failure
    return {
      screenData: createErrorScreen(errorMessage),
    };
  }
}

/**
 * Error Recovery Node
 * Attempts to recover from errors or returns graceful error screen
 * Enhanced with specific handling for parsing errors
 */
export async function errorRecoveryNode(
  state: AIOSState,
  config: RunnableConfig
): Promise<Partial<AIOSState>> {
  const context = config.configurable as NodeContext;
  logger.debug('Running error recovery node', { error: state.error });


  if (!state.error) {
    return {};
  }

  const errorMessage = state.error.message.toLowerCase();
  const isParseError =
    errorMessage.includes('parse') ||
    errorMessage.includes('no object generated') ||
    errorMessage.includes('validation') ||
    errorMessage.includes('could not parse');

  // Special handling for parsing errors - try simplified generation
  if (isParseError && state.error.retryCount < 2) {
    logger.info('Attempting parse error recovery', {
      retryCount: state.error.retryCount,
      errorMessage: state.error.message,
    });

    // Try to generate a simplified screen
    try {
      const simplifiedScreen = await generateSimplifiedScreen(
        state.currentScreenId,
        context
      );

      return {
        error: null,
        screenData: simplifiedScreen,
        messages: [
          ...state.messages,
          new AIMessage('Recovered from parse error with simplified screen.'),
        ],
      };
    } catch (recoveryError) {
      logger.error('Parse error recovery failed:', recoveryError);
      // Fall through to standard error handling
    }
  }

  // If error is recoverable and retry count is low, attempt standard recovery
  if (state.error.recoverable && state.error.retryCount < 3) {
    logger.info('Attempting error recovery', { retryCount: state.error.retryCount });

    return {
      error: null,
      messages: [
        ...state.messages,
        new AIMessage('Recovered from error, retrying...'),
      ],
    };
  }

  return {
    screenData: createErrorScreen(state.error.message),
  };
}

/**
 * Generate a simplified screen for error recovery
 * Uses a minimal schema to increase success rate
 */
async function generateSimplifiedScreen(
  screenId: string,
  context: NodeContext
): Promise<ScreenDefinition> {
  const { z } = await import('zod');

  // Minimal schema with only required fields
  const MinimalScreenSchema = z.object({
    screenId: z.string(),
    layout: z.object({
      type: z.literal('box'),
      props: z.object({
        id: z.string(),
        direction: z.enum(['column', 'row']),
        title: z.string().optional(),
        children: z.array(z.any()).optional(),
      }),
    }),
    meta: z.object({
      message: z.string().optional(),
    }).optional(),
  });

  const result = await context.llmProvider.generateStructured(
    RECOVERY_SYSTEM_PROMPT,
    RECOVERY_USER_TEMPLATE(screenId),
    MinimalScreenSchema
  );

  // Cast to full ScreenDefinition (minimal schema is compatible)
  return result.object as ScreenDefinition;
}

/**
 * Create error screen for generation failures
 */
function createErrorScreen(errorMessage: string): ScreenDefinition {
  return {
    ...ERROR_SCREEN,
    meta: {
      ...ERROR_SCREEN.meta,
      message: `Error: ${errorMessage}`,
    },
  };
}
