/**
 * AIOS System Tools
 * Built-in tools for system operations, file access, and state queries.
 */

import { z } from 'zod';
import type { AIOSTool, ToolContext, ToolResult } from './base';
import { globalToolRegistry } from './base';

/**
 * Get system status tool
 */
const getSystemStatusTool: AIOSTool = {
  name: 'get_system_status',
  description: 'Get current system status including memory usage, active processes, and uptime',
  parameters: z.object({}),
  isReadOnly: true,
  async execute(_params: unknown, context: ToolContext): Promise<ToolResult> {
    try {
      // Simulated system status
      const status = {
        screenId: context.screenId,
        timestamp: Date.now(),
        memory: {
          used: Math.floor(Math.random() * 1024),
          total: 4096,
          unit: 'MB',
        },
        processes: [
          { name: 'kernel', pid: 1, status: 'running' },
          { name: 'renderer', pid: 2, status: 'running' },
        ],
        uptime: process.uptime ? process.uptime() : 0,
      };

      return {
        success: true,
        data: status,
        message: `System status retrieved for screen: ${context.screenId}`,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: 'Failed to retrieve system status',
      };
    }
  },
};

/**
 * Read file tool
 */
const readFileTool: AIOSTool = {
  name: 'read_file',
  description: 'Read contents of a file from the virtual filesystem',
  parameters: z.object({
    path: z.string().describe('File path to read'),
  }),
  isReadOnly: true,
  async execute(params: { path: string }, _context: ToolContext): Promise<ToolResult> {
    try {
      // Simulated file read - in production, this would access actual storage
      const virtualFiles: Record<string, string> = {
        '/etc/motd': 'Welcome to AIOS v1.0',
        '/var/log/system.log': 'System initialized successfully',
        '/home/user/profile.json': JSON.stringify({ name: 'User', theme: 'dark' }),
      };

      const content = virtualFiles[params.path];
      if (content === undefined) {
        return {
          success: false,
          error: 'File not found',
          message: `File not found: ${params.path}`,
        };
      }

      return {
        success: true,
        data: { path: params.path, content },
        message: `File read successfully: ${params.path}`,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: `Failed to read file: ${params.path}`,
      };
    }
  },
};

/**
 * Write file tool
 */
const writeFileTool: AIOSTool = {
  name: 'write_file',
  description: 'Write contents to a file in the virtual filesystem',
  parameters: z.object({
    path: z.string().describe('File path to write'),
    content: z.string().describe('Content to write'),
  }),
  isReadOnly: false,
  async execute(params: { path: string; content: string }, _context: ToolContext): Promise<ToolResult> {
    try {
      // Simulated file write
      return {
        success: true,
        data: { path: params.path, bytesWritten: params.content.length },
        message: `File written successfully: ${params.path} (${params.content.length} bytes)`,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: `Failed to write file: ${params.path}`,
      };
    }
  },
};

/**
 * List directory tool
 */
const listDirectoryTool: AIOSTool = {
  name: 'list_directory',
  description: 'List contents of a directory',
  parameters: z.object({
    path: z.string().describe('Directory path to list'),
  }),
  isReadOnly: true,
  async execute(params: { path: string }, _context: ToolContext): Promise<ToolResult> {
    try {
      // Simulated directory listing
      const virtualDirs: Record<string, Array<{ name: string; type: 'file' | 'directory' }>> = {
        '/': [
          { name: 'etc', type: 'directory' },
          { name: 'var', type: 'directory' },
          { name: 'home', type: 'directory' },
        ],
        '/home': [{ name: 'user', type: 'directory' }],
        '/home/user': [
          { name: 'documents', type: 'directory' },
          { name: 'profile.json', type: 'file' },
        ],
      };

      const entries = virtualDirs[params.path] || [];

      return {
        success: true,
        data: { path: params.path, entries },
        message: `Directory listed: ${params.path} (${entries.length} entries)`,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: `Failed to list directory: ${params.path}`,
      };
    }
  },
};

/**
 * Query context tool
 */
const queryContextTool: AIOSTool = {
  name: 'query_context',
  description: 'Query application context data by key',
  parameters: z.object({
    key: z.string().describe('Context key to query'),
  }),
  isReadOnly: true,
  async execute(params: { key: string }, context: ToolContext): Promise<ToolResult> {
    try {
      const value = context.appContext[params.key];

      if (value === undefined) {
        return {
          success: false,
          error: 'Key not found',
          message: `Context key not found: ${params.key}`,
        };
      }

      return {
        success: true,
        data: { key: params.key, value },
        message: `Context retrieved: ${params.key}`,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: `Failed to query context: ${params.key}`,
      };
    }
  },
};

/**
 * Update context tool
 */
const updateContextTool: AIOSTool = {
  name: 'update_context',
  description: 'Update application context data',
  parameters: z.object({
    key: z.string().describe('Context key to update'),
    value: z.any().describe('New value'),
  }),
  isReadOnly: false,
  async execute(params: { key: string; value: unknown }, context: ToolContext): Promise<ToolResult> {
    try {
      context.appContext[params.key] = params.value;

      return {
        success: true,
        data: { key: params.key, value: params.value },
        message: `Context updated: ${params.key}`,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        message: `Failed to update context: ${params.key}`,
      };
    }
  },
};

/**
 * Register all system tools
 */
export function registerSystemTools(): void {
  globalToolRegistry.register(getSystemStatusTool);
  globalToolRegistry.register(readFileTool);
  globalToolRegistry.register(writeFileTool);
  globalToolRegistry.register(listDirectoryTool);
  globalToolRegistry.register(queryContextTool);
  globalToolRegistry.register(updateContextTool);
}

export {
  getSystemStatusTool,
  readFileTool,
  writeFileTool,
  listDirectoryTool,
  queryContextTool,
  updateContextTool,
};
