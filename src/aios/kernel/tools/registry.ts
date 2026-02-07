/**
 * AIOS Tools Registry
 *
 * Tool definitions registry and execution utilities.
 */

import type { ISession } from '../../protocol/core';
import type { ToolDefinition, ToolResult } from '../types';
import { executeUpdateUI, executeSysOp } from './executors';
import { createNavigateAction } from './action-builders';

/**
 * Tool definition for UPDATE_UI.
 */
export const updateUITool: ToolDefinition = {
  name: 'UPDATE_UI',
  description: `Update the terminal UI with a new VDOM tree.

This is the PRIMARY tool for ALL UI rendering. Use this to display any content, create interactive forms, menus, or layouts. The VDOM supports four component types:

1. **box** - Container component with optional borders, padding, and layout direction
   - Use for: grouping elements, creating panels, defining layouts
   - Props: borderStyle ('single'|'double'|'round'|'classic'), title, padding, flexDirection ('row'|'column')

2. **text** - Static text display with formatting options
   - Use for: labels, messages, headers, content display
   - Props: content (required), color, bold, wrap

3. **list** - Interactive menu or selection list
   - Use for: menus, option selectors, navigation lists
   - Props: items (array of {id, label, metadata?}), selectedIndex, title

4. **input** - Text input field for user data entry
   - Use for: forms, text entry, password fields
   - Props: label, placeholder, value, type ('text'|'password'|'number'), focused

---

**List Component Examples:**

Basic menu:
{ type: "list", props: { title: "Main Menu", items: [{id: "1", label: "Option 1"}, {id: "2", label: "Option 2"}], selectedIndex: 0 } }

Selection list with metadata:
{ type: "list", props: { title: "Files", items: [{id: "file1", label: "document.txt", metadata: {size: "2KB", modified: "2024-01-01"}}, {id: "file2", label: "image.png", metadata: {size: "1.5MB", modified: "2024-01-02"}}], selectedIndex: 0 } }

---

**Input Component Examples:**

Text input with label:
{ type: "input", props: { label: "Username", placeholder: "Enter username...", value: "", focused: true } }

Password input:
{ type: "input", props: { label: "Password", type: "password", value: "", focused: false } }

Number input:
{ type: "input", props: { label: "Age", type: "number", placeholder: "Enter your age", value: "" } }

---

**Box Component Examples:**

Container with border:
{ type: "box", props: { borderStyle: "single", title: "My App", padding: 1 }, children: [...] }

Row layout (horizontal):
{ type: "box", props: { flexDirection: "row" }, children: [...] }

Column layout (vertical):
{ type: "box", props: { flexDirection: "column" }, children: [...] }

---

**Text Component Examples:**

Colored text:
{ type: "text", props: { content: "Hello!", color: "green", bold: true } }

Plain text:
{ type: "text", props: { content: "Welcome to the system." } }

---

**Complete Complex Example (Login Form):**

{
  type: "box",
  props: { borderStyle: "round", title: "Login Form", padding: 1 },
  children: [
    { type: "text", props: { content: "Please enter your credentials:" } },
    { type: "input", props: { label: "Username", placeholder: "Enter username...", focused: true } },
    { type: "input", props: { label: "Password", type: "password" } },
    { type: "list", props: { items: [{id: "login", label: "Login"}, {id: "cancel", label: "Cancel"}], selectedIndex: 0 } }
  ]
}

---

**Important Notes:**
- Always set 'focused: true' on the input the user should interact with first
- Use 'selectedIndex' to highlight the current menu option (0-based indexing)
- Box children are rendered in order (top-to-bottom for column, left-to-right for row)
- Nested boxes can create complex layouts`,
  parameters: {
    type: 'object',
    properties: {
      root: {
        type: 'object',
        description: 'Root UI component (box, text, list, or input)',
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
