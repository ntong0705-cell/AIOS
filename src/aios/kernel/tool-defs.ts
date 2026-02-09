/**
 * Tool Definitions for OpenAI Function Calling
 *
 * Defines the UPDATE_UI and EXEC_SYS tools used by the AIOS agent.
 */

import { OpenAI } from 'openai';

// ==========================================
// Tool Definitions for OpenAI
// ==========================================

export const UPDATE_UI_TOOL: OpenAI.Chat.ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'UPDATE_UI',
    description: `Update the terminal UI with a new VDOM tree.

This is the primary tool for displaying content to the user. You can create:
- Boxes with borders (single, double, round, classic)
- Text with colors and formatting
- Nested layouts with flexDirection (row/column)
- Titled panels and containers

Examples:
1. Simple message: { type: "box", props: { borderStyle: "single" }, children: [{ type: "text", props: { content: "Hello" } }] }
2. Two-column layout: { type: "box", props: { flexDirection: "row" }, children: [...] }
3. Colored text: { type: "text", props: { content: "Error!", color: "red", bold: true } }`,
    parameters: {
      type: 'object',
      properties: {
        root: {
          type: 'object',
          description: 'Root UI component with type, props, and optional children',
          properties: {
            type: {
              type: 'string',
              enum: ['box', 'text'],
              description: 'Component type',
            },
            id: {
              type: 'string',
              description: 'Optional semantic identifier',
            },
            props: {
              type: 'object',
              description: 'Component-specific properties',
            },
            children: {
              type: 'array',
              description: 'Child components (for boxes)',
              items: {
                type: 'object',
              },
            },
          },
          required: ['type', 'props'],
        },
        focusedId: {
          type: 'string',
          description: 'Optional ID of element to focus',
        },
      },
      required: ['root'],
    },
  },
};

export const SYS_OP_TOOL: OpenAI.Chat.ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'EXEC_SYS',
    description: `Execute a system operation command.

Available commands:
- clear: Clear the terminal screen
- echo [message]: Print a message to the system log
- navigate [path]: Navigate to a different view/path
- set_context [key] [value]: Set a context variable

Use these for system-level operations that don't directly affect the UI.

Note: Command execution is disabled for security. Use UPDATE_UI for displaying output.`,
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'Command name (clear, echo, navigate, set_context)',
        },
        args: {
          type: 'array',
          items: { type: 'string' },
          description: 'Command arguments',
        },
      },
      required: ['command'],
    },
  },
};

export const TOOLS: OpenAI.Chat.ChatCompletionTool[] = [UPDATE_UI_TOOL, SYS_OP_TOOL];
