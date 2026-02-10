/**
 * AIOS Tools Registry
 *
 * Tool definitions registry and execution utilities.
 */

import type { ISession } from '@/schemas/core';
import type { ToolDefinition, ToolResult } from '@/schemas/agent';
import { executeUpdateUI, executeSysOp } from './executors';
import { createNavigateAction } from './action-builders';

/**
 * Tool definition for UPDATE_UI.
 * @deprecated Use TML tags (<Box>, <Text>, etc.) directly in response stream.
 */
export const updateUITool: ToolDefinition = {
  name: 'UPDATE_UI',
  description: `[DEPRECATED] DO NOT USE THIS TOOL. 
Emit TML tags (<Box>, <Text>, <List>, <Input>) directly in your response text stream instead.
TML is 10x more token-efficient and supports real-time streaming.`,
  parameters: {
    type: 'object',
    properties: {
      root: {
        type: 'object',
        description: 'Root UI component (Box, Text, List, or Input)',
      },
      focusedId: {
        type: 'string',
        description: 'Optional ID of element to focus',
      },
    },
    required: ['root'],
  },
  execute: executeUpdateUI,
};

/**
 * Tool definition for NAVIGATE.
 */
export const navigateTool: ToolDefinition = {
  name: 'NAVIGATE',
  description: `Navigate to a different system path or application context.

Use this to change the overall state of the OS, such as switching from "Home" to "Settings" or opening a specific folder in the File Manager.`,
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Target path or context name (e.g., "/settings", "file_manager")',
      },
      params: {
        type: 'object',
        description: 'Optional navigation parameters',
      },
    },
    required: ['path'],
  },
  execute: async (params: any, _session: ISession) => {
    const action = createNavigateAction(params.path, params.params);
    return {
      success: true,
      data: { message: `Navigating to ${params.path}`, path: params.path },
      action,
      actions: [action],
    };
  },
};

/**
 * Tool definition for EXEC_SYS.
 */
export const sysOpTool: ToolDefinition = {
  name: 'EXEC_SYS',
  description: `Execute a system operation via the Virtual File System (VFS).

VFS Paths:
- /sys/energy - Read/write system energy level (0-100)
- /sys/heat - Read/write system heat level (reasoning density)
- /sys/load - Read cognitive load (read-only)
- /dev/ui/root - Read/write UI root VDOM node
- /dev/ui/focused - Read/write focused element ID
- /proc/mode - Read/write system mode (BOOT, ROOT, APP, INTERRUPT)
- /proc/session - Read session metadata

Methods:
- read: Read the current value at the path
- write: Write a new value to the path
- exec: Execute a command at the path (e.g., mode switch)

Examples:
- Read energy: { path: "/sys/energy", method: "read" }
- Write energy: { path: "/sys/energy", method: "write", payload: 80 }
- Switch mode: { path: "/proc/mode", method: "exec", payload: { cmd: "switch", args: ["ROOT"] } }`,
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'VFS path (e.g., /sys/energy, /proc/mode)',
      },
      method: {
        type: 'string',
        enum: ['read', 'write', 'exec'],
        description: 'VFS operation method',
      },
      payload: {
        type: 'object',
        description: 'Data to write or command arguments for exec',
      },
    },
    required: ['path', 'method'],
  },
  execute: executeSysOp,
};

/**
 * Registry of all available tools.
 */
export const TOOL_REGISTRY: Record<string, ToolDefinition> = {
  UPDATE_UI: updateUITool,
  EXEC_SYS: sysOpTool,
  NAVIGATE: navigateTool,
};

/**
 * List of all tool definitions for LangChain integration.
 */
export const ALL_TOOLS: ToolDefinition[] = Object.values(TOOL_REGISTRY);

/**
 * Execute a tool by name with given parameters.
 */
export async function executeTool(
  toolName: string,
  params: Record<string, any>,
  session: ISession
): Promise<ToolResult> {
  const tool = TOOL_REGISTRY[toolName];
  if (!tool) {
    return {
      success: false,
      error: `Unknown tool: ${toolName}`,
    };
  }

  try {
    return await tool.execute(params, session);
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Convert tool definitions to LangChain tool format.
 */
export function toLangChainTools(): Array<{
  name: string;
  description: string;
  parameters: object;
}> {
  return ALL_TOOLS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));
}

/**
 * Get tool descriptions formatted for prompts.
 */
export function getToolDescriptionsForPrompt(): string {
  return ALL_TOOLS.map((tool) => {
    const params = JSON.stringify(tool.parameters, null, 2);
    return `Tool: ${tool.name}
Description: ${tool.description}
Parameters: ${params}`;
  }).join('\n\n');
}
