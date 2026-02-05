/**
 * AIOS Kernel Runtime
 * LangGraph-based kernel implementing the Kernel interface.
 * Manages state and generates UI intents (ScreenDefinitions).
 *
 * Architecture:
 * - KQV Decoupling: Uses LLMProvider abstraction for LLM operations
 * - Tool Integration: Supports tool calling via toolNode
 * - State Management: Enhanced StateAnnotation with reasoning and error handling
 * - Singleton Pattern: Prevents duplicate kernel instances in API routes
 */

import { StateGraph } from '@langchain/langgraph';
// Note: MemorySaver is imported from @langchain/langgraph for compatibility
import { MemorySaver } from '@langchain/langgraph';
import {
  createInitialState,
  ERROR_SCREEN,
  INITIAL_SCREEN,
  StateAnnotation,
  type AIOSState,
  updateSessionActivity,
} from './state';
import {
  reasoningNode,
  generationNode,
  toolNode,
  errorRecoveryNode,
  type NodeContext,
} from './nodes';
import type { LLMConfig } from './llm';
import { VercelAIProvider, type LLMProvider } from './providers';
import type { ScreenDefinition, UserAction } from '../protocol/schema';
import { logger } from '../bridge/logger';
import { HumanMessage, type BaseMessage } from '@langchain/core/messages';
import { registerSystemTools } from './tools';

// Initialize system tools
registerSystemTools();

/**
 * Kernel configuration
 */
export interface KernelConfig {
  /** LLM provider (overrides llm config if provided) */
  llmProvider?: LLMProvider;
  /** LLM configuration (used if llmProvider not provided) */
  llm?: LLMConfig;
  /** System prompt for screen generation */
  systemPrompt?: string;
  /** Initial screen ID */
  initialScreenId?: string;
  /** Enable checkpoint persistence */
  enablePersistence?: boolean;
}

/**
 * Resolved kernel configuration with all defaults applied
 */
interface ResolvedKernelConfig {
  llm: Required<LLMConfig>;
  systemPrompt: string;
  initialScreenId: string;
  enablePersistence: boolean;
  llmProvider?: LLMProvider;
}

/**
 * Resolve config with defaults
 */
function resolveConfig(config: KernelConfig): ResolvedKernelConfig {
  return {
    llm: {
      model: 'gpt-4o-mini',
      apiKey: '',
      baseURL: '',
      temperature: 0.7,
      maxRetries: 3,
      ...config.llm,
    },
    systemPrompt: config.systemPrompt || DEFAULT_SYSTEM_PROMPT,
    initialScreenId: config.initialScreenId || 'home_menu',
    enablePersistence: config.enablePersistence ?? false,
    llmProvider: config.llmProvider,
  };
}

/**
 * Default system prompt for screen generation
 */
const DEFAULT_SYSTEM_PROMPT = `You are the UI engine for AIOS (AI Operating System).
Your role is to generate ScreenDefinition JSON that renders on a 30x20 terminal grid.

SCREEN DEFINITION RULES:
1. Dimensions: Maximum 30 columns x 20 rows
2. Components:
   - 'box': Container with optional border (single, double, round, bold)
   - 'text': Simple text with color and alignment
   - 'input': Text input field
   - 'select': Menu with options
   - 'divider': Horizontal line
3. Colors: black, red, green, yellow, blue, magenta, cyan, white, gray
4. Alignment: left, center, right

LAYOUT GUIDELINES:
- Use boxes with borders for main panels
- Keep text concise (30 char limit per line)
- Use dividers to separate sections
- Always include navigation hints in footer
- Set focusId in meta for the interactive element

TOOL CALLING:
The following tools are available:
- get_system_status: Get current system status
- read_file: Read file contents
- write_file: Write to a file
- list_directory: List directory contents
- query_context: Query application context
- update_context: Update application context

RESPOND ONLY with valid ScreenDefinition JSON matching the schema.`;

/**
 * AIOS Kernel Class
 * Implements the Kernel interface expected by the runtime
 *
 * Features:
 * - KQV Architecture: LLM logic decoupled via LLMProvider
 * - Tool Integration: Optional tool calling support
 * - Error Recovery: Automatic retry and graceful degradation
 * - Persistence: Optional checkpoint saving
 */
export class AIOSKernel {
  private graph: any;
  private app: any = null;
  private currentState: AIOSState;
  private config: ResolvedKernelConfig;
  private nodeContext: NodeContext;
  private checkpointer: MemorySaver | null = null;

  constructor(config: KernelConfig) {
    logger.info('Initializing AIOS Kernel');

    // Merge with defaults
    this.config = resolveConfig(config);

    // Initialize LLM provider
    const llmProvider =
      this.config.llmProvider ||
      new VercelAIProvider({
        model: this.config.llm.model,
        apiKey: this.config.llm.apiKey,
        baseURL: this.config.llm.baseURL,
        temperature: this.config.llm.temperature,
        maxRetries: this.config.llm.maxRetries,
      });

    // Initialize state
    this.currentState = createInitialState();
    this.currentState.currentScreenId = this.config.initialScreenId;

    // Initialize node context with KQV decoupling
    this.nodeContext = {
      llmProvider,
      systemPrompt: this.config.systemPrompt,
    };

    // Initialize checkpointer if persistence enabled
    if (this.config.enablePersistence) {
      this.checkpointer = new MemorySaver();
    }

    // Build the state graph
    this.graph = this.buildGraph();

    logger.info('AIOS Kernel initialized', {
      screenId: this.currentState.currentScreenId,
      provider: llmProvider.id,
      persistence: this.config.enablePersistence,
    });
  }

  /**
   * Build the LangGraph state machine
   * Graph: START -> reasoning -> [tool] -> generation -> END
   *                    |
   *                    v
   *              errorRecovery (on error)
   */
  private buildGraph(): any {
    const graph = new StateGraph(StateAnnotation);

    // Add reasoning node - decides next state
    graph.addNode('reasoning', async (state: AIOSState) => {
      const result = await reasoningNode(state, this.nodeContext);
      return result;
    });

    // Add tool node - executes tools if needed
    graph.addNode('tool', async (state: AIOSState) => {
      const result = await toolNode(state, this.nodeContext);
      return result;
    });

    // Add generation node - creates screen definition
    graph.addNode('generation', async (state: AIOSState) => {
      const result = await generationNode(state, this.nodeContext);
      return result;
    });

    // Add error recovery node
    graph.addNode('errorRecovery', async (state: AIOSState) => {
      const result = await errorRecoveryNode(state, this.nodeContext);
      return result;
    });

    // Define edges using conditional edges for all routing
    // @ts-ignore - LangGraph types are strict about node names
    graph.addConditionalEdges('__start__', () => 'reasoning');

    // reasoning -> [tool/generation/errorRecovery]
    // @ts-ignore - LangGraph types are strict about node names
    graph.addConditionalEdges('reasoning', (state: AIOSState) => {
      if (state.error) {
        return 'errorRecovery';
      }
      if (state.context._pendingTool) {
        return 'tool';
      }
      return 'generation';
    });

    // tool -> generation
    // @ts-ignore - LangGraph types are strict about node names
    graph.addConditionalEdges('tool', () => 'generation');

    // errorRecovery -> [reasoning/generation]
    // @ts-ignore - LangGraph types are strict about node names
    graph.addConditionalEdges('errorRecovery', (state: AIOSState) => {
      if (state.error?.recoverable && state.error.retryCount < 3) {
        return 'reasoning';
      }
      return 'generation';
    });

    // generation -> [errorRecovery/END]
    // @ts-ignore - LangGraph types are strict about node names
    graph.addConditionalEdges('generation', (state: AIOSState) => {
      if (state.error && state.error.recoverable && state.error.retryCount < 3) {
        return 'errorRecovery';
      }
      return '__end__';
    });

    return graph;
  }

  /**
   * Compile the graph (lazy initialization)
   */
  private async compile() {
    if (!this.app) {
      logger.debug('Compiling LangGraph');
      const compileOptions: { checkpointer?: MemorySaver } = {};
      if (this.checkpointer) {
        compileOptions.checkpointer = this.checkpointer;
      }
      this.app = await this.graph.compile(compileOptions);
    }
    return this.app;
  }

  /**
   * Hydrate kernel state from external source (e.g. API request)
   */
  hydrate(state: Partial<AIOSState>): void {
    this.currentState = {
      ...this.currentState,
      ...state,
    };
    logger.debug('Kernel hydrated', {
      screenId: this.currentState.currentScreenId,
      msgCount: this.currentState.messages.length,
      reasoningSteps: this.currentState.reasoningSteps.length,
    });
  }

  /**
   * Get full state snapshot (for serialization)
   */
  getState(): AIOSState {
    return this.currentState;
  }

  /**
   * Get current screen definition
   * Returns immediately without LLM call
   */
  getCurrentScreen(): ScreenDefinition {
    return this.currentState.screenData;
  }

  /**
   * Process a user action and return new screen
   * This is the main entry point for the runtime
   */
  async processAction(action: UserAction): Promise<ScreenDefinition> {
    logger.info('Processing user action', {
      type: action.type,
      componentId: action.componentId,
    });

    // Update session activity
    updateSessionActivity(this.currentState);

    try {
      // Update state with user action
      this.currentState.userLastAction = action;

      // Run the graph
      const compiled = await this.compile();

      const invokeConfig = this.checkpointer
        ? { configurable: { thread_id: this.currentState.session.id } }
        : undefined;

      const result = await compiled.invoke(this.currentState, invokeConfig);

      // Update current state with results
      this.mergeStateUpdate(result);

      logger.info('Action processed', {
        screenId: this.currentState.currentScreenId,
        message: this.currentState.screenData.meta?.message,
        reasoningSteps: this.currentState.reasoningSteps.length,
        toolCalls: this.currentState.toolCalls.length,
      });

      return this.currentState.screenData;
    } catch (error) {
      logger.error('Failed to process action:', error);

      // Set error state
      this.currentState.error = {
        code: 'PROCESS_ACTION_FAILED',
        message: error instanceof Error ? error.message : 'Unknown error',
        recoverable: true,
        retryCount: (this.currentState.error?.retryCount ?? 0) + 1,
      };

      // Return error screen but don't update state
      return ERROR_SCREEN;
    }
  }

  /**
   * Merge state update from graph execution
   */
  private mergeStateUpdate(result: Partial<AIOSState>): void {
    const keys: Array<keyof AIOSState> = [
      'messages', 'currentScreenId', 'screenData', 'context',
      'reasoningSteps', 'toolCalls', 'error', 'session'
    ];

    for (const key of keys) {
      if (result[key] !== undefined) {
        (this.currentState as any)[key] = result[key];
      }
    }
  }

  /**
   * Get current kernel statistics
   */
  getStats(): {
    messageCount: number;
    currentScreenId: string;
    contextKeys: string[];
    reasoningSteps: number;
    toolCalls: number;
    sessionId: string;
    requestCount: number;
  } {
    return {
      messageCount: this.currentState.messages.length,
      currentScreenId: this.currentState.currentScreenId,
      contextKeys: Object.keys(this.currentState.context),
      reasoningSteps: this.currentState.reasoningSteps.length,
      toolCalls: this.currentState.toolCalls.length,
      sessionId: this.currentState.session.id,
      requestCount: this.currentState.session.requestCount,
    };
  }

  /**
   * Reset kernel to initial state
   */
  reset(): void {
    logger.info('Resetting kernel state');
    this.currentState = createInitialState();
    this.currentState.currentScreenId = this.config.initialScreenId;
    this.app = null;
  }
}

// ============================================================================
// Singleton Pattern for API Route Optimization
// Prevents duplicate kernel instances across requests
// ============================================================================

let kernelInstance: AIOSKernel | null = null;
let kernelConfig: KernelConfig | null = null;

/**
 * Create or retrieve singleton kernel instance
 * Use this in API routes to prevent duplicate initialization
 */
export function getKernelInstance(config?: KernelConfig): AIOSKernel {
  // If config provided and different from cached, create new instance
  if (config) {
    const configChanged =
      !kernelConfig ||
      JSON.stringify(config.llm) !== JSON.stringify(kernelConfig.llm) ||
      config.systemPrompt !== kernelConfig.systemPrompt;

    if (configChanged || !kernelInstance) {
      logger.info('Creating new kernel instance (config changed or first init)');
      kernelInstance = new AIOSKernel(config);
      kernelConfig = config;
    }
  }

  // If no instance exists and no config provided, create from env
  if (!kernelInstance) {
    logger.info('Creating kernel instance from environment');
    kernelInstance = createKernelFromEnv();
    kernelConfig = {
      llm: {
        model: process.env.AIOS_MODEL || 'gpt-4o-mini',
        apiKey: process.env.OPENAI_API_KEY,
        baseURL: process.env.AIOS_BASE_URL,
        temperature: 0.7,
        maxRetries: 3,
      },
    };
  }

  return kernelInstance;
}

/**
 * Clear singleton instance (for testing or config reload)
 */
export function clearKernelInstance(): void {
  kernelInstance = null;
  kernelConfig = null;
  logger.info('Kernel singleton instance cleared');
}

/**
 * Create kernel with environment-based configuration
 * Creates a new instance each time - prefer getKernelInstance for API routes
 */
export function createKernelFromEnv(): AIOSKernel {
  const model = process.env.AIOS_MODEL || 'gpt-4o-mini';
  const apiKey = process.env.OPENAI_API_KEY;
  const baseURL = process.env.AIOS_BASE_URL;

  if (!apiKey) {
    logger.warn('OPENAI_API_KEY not set. Kernel will fail on first action.');
  }

  return new AIOSKernel({
    llm: {
      model,
      apiKey,
      baseURL,
      temperature: 0.7,
      maxRetries: 3,
    },
    enablePersistence: process.env.AIOS_ENABLE_PERSISTENCE === 'true',
  });
}
