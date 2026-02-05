/**
 * AIOS Kernel Tool System
 * Base definitions for tool integration following LangChain patterns.
 */

import { z } from 'zod';

/**
 * Tool execution context
 * Provides access to system state and services
 */
export interface ToolContext {
  /** Current screen ID */
  screenId: string;
  /** Application context data */
  appContext: Record<string, unknown>;
  /** User session information */
  session?: {
    id: string;
    [key: string]: unknown;
  };
}

/**
 * Tool execution result
 */
export interface ToolResult {
  /** Success status */
  success: boolean;
  /** Result data */
  data?: unknown;
  /** Error message if failed */
  error?: string;
  /** Human-readable description */
  message: string;
}

/**
 * Tool definition interface
 * Aligned with LangChain's BaseTool pattern
 */
export interface AIOSTool<TParams = unknown, TOutput = unknown> {
  /** Unique tool identifier */
  name: string;
  /** Human-readable description */
  description: string;
  /** Zod schema for parameter validation */
  parameters: z.ZodSchema<TParams>;
  /** Whether tool modifies state */
  isReadOnly: boolean;
  /**
   * Execute the tool
   * @param params - Validated parameters
   * @param context - Execution context
   * @returns Tool execution result
   */
  execute(params: TParams, context: ToolContext): Promise<ToolResult>;
}

/**
 * Tool registry for managing available tools
 */
export class ToolRegistry {
  private tools = new Map<string, AIOSTool>();

  register(tool: AIOSTool): void {
    this.tools.set(tool.name, tool);
  }

  unregister(name: string): boolean {
    return this.tools.delete(name);
  }

  get(name: string): AIOSTool | undefined {
    return this.tools.get(name);
  }

  list(): AIOSTool[] {
    return Array.from(this.tools.values());
  }

  /**
   * Convert tools to LangChain tool format
   * For use with LangGraph's ToolNode
   */
  toLangChainTools(): Array<{
    name: string;
    description: string;
    schema: z.ZodSchema<unknown>;
    invoke: (input: unknown) => Promise<unknown>;
  }> {
    return Array.from(this.tools.values()).map(tool => ({
      name: tool.name,
      description: tool.description,
      schema: tool.parameters,
      invoke: async (input: unknown) => {
        const result = await tool.execute(input as never, {
          screenId: 'unknown',
          appContext: {},
        });
        return result.success ? result.data : { error: result.error };
      },
    }));
  }
}

/** Global tool registry */
export const globalToolRegistry = new ToolRegistry();
