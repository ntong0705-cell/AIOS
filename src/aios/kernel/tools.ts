/**
 * AIOS Kernel Tools
 *
 * Tool definitions for the ReAct agent.
 * Tools allow the agent to interact with the system - updating UI, executing commands, etc.
 */

import { z } from 'zod';
import type { ISession, IAgentAction, IVirtualNode } from '../protocol/core';
import type { ToolDefinition, ToolResult, UIComponent } from './types';
import { UIComponentSchema, SystemModeSchema } from '../protocol/schema';
import { getVFSDispatcher, type VFSOperation } from './vfs';

// ==========================================
// Tool Parameter Schemas
// ==========================================

/**
 * Schema for update_ui tool parameters.
 */
export const UpdateUIParamsSchema = z.object({
  root: z.lazy(() => UIComponentSchema).describe('Root UI component (box, text, list, or input)'),
  focusedId: z.string().optional().describe('ID of the element to focus'),
});

/**
 * Schema for sys_op tool parameters (VFS-based).
 */
export const SysOpParamsSchema = z.object({
  path: z.string().describe('VFS path (e.g., /sys/energy, /proc/mode)'),
  method: z.enum(['read', 'write', 'exec']).describe('VFS operation method'),
  payload: z.any().optional().describe('Data to write or command arguments for exec'),
});

// ==========================================
// Tool Implementations
// ==========================================

/**
 * Validates a VDOM component against the schema.
 */
function validateUIComponent(component: unknown): { valid: boolean; error?: string } {
  const result = UIComponentSchema.safeParse(component);
  if (result.success) {
    return { valid: true };
  } else {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return { valid: false, error: issues };
  }
}

/**
 * update_ui tool: Updates the terminal UI with a new VDOM tree.
 */
export async function executeUpdateUI(
  params: z.infer<typeof UpdateUIParamsSchema>,
  session: ISession
): Promise<ToolResult> {
  // Validate the VDOM component
  const validation = validateUIComponent(params.root);
  if (!validation.valid) {
    return {
      success: false,
      error: `Invalid VDOM: ${validation.error}`,
    };
  }

  // Create the action
  // Safe cast: params.root has been validated by UIComponentSchema in validateUIComponent
  const action: IAgentAction = {
    type: 'UPDATE_UI',
    payload: {
      root: params.root as IVirtualNode,
      focusedId: params.focusedId,
    },
  };

  // Safe access: type is validated by schema to be one of the allowed component types
  const validatedRoot = params.root as { type: string };

  return {
    success: true,
    data: {
      message: 'UI updated successfully',
      componentType: validatedRoot.type ?? 'unknown',
    },
    action,
    actions: [action],
  };
}

/**
 * sys_op tool: Executes a system operation via VFS.
 */
export async function executeSysOp(
  params: z.infer<typeof SysOpParamsSchema>,
  session: ISession
): Promise<ToolResult> {
  const { path, method, payload } = params;

  // Get VFS dispatcher
  const vfs = getVFSDispatcher();

  // Validate and execute VFS operation
  // Schema validation ensures method is one of the allowed values, but we double-check at runtime
  const validMethods = ['read', 'write', 'exec'] as const;
  if (!validMethods.includes(method)) {
    return {
      success: false,
      error: `Invalid VFS method: ${method}. Must be one of: ${validMethods.join(', ')}`,
    };
  }

  const result = await vfs.execute({
    path,
    operation: method as VFSOperation,
    data: payload,
    session,
  });

  if (!result.success) {
    return {
      success: false,
      error: result.error ?? 'VFS operation failed',
    };
  }

  // Create the action
  const action: IAgentAction = {
    type: 'EXEC_SYS',
    payload: {
      path,
      method,
      payload,
      result: result.data,
    },
  };

  return {
    success: true,
    data: {
      path,
      method,
      result: result.data,
    },
    action,
    actions: [action],
  };
}

// ==========================================
// Tool Definitions Registry
// ==========================================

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
 * tool definition for NAVIGATE.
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
  execute: async (params: any, session: ISession) => {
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

// ==========================================
// Tool Execution Utilities
// ==========================================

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

// ==========================================
// Action Builders
// ==========================================

/**
 * Creates an UPDATE_UI action from a VDOM component.
 * Note: Component should be validated before calling this function.
 */
export function createUpdateUIAction(
  component: UIComponent,
  focusedId?: string
): IAgentAction {
  // Safe cast: UIComponent type is validated by the function parameter type
  return {
    type: 'UPDATE_UI',
    payload: {
      root: component as IVirtualNode,
      focusedId,
    },
  };
}

/**
 * Creates an EXEC_SYS action.
 */
export function createSysOpAction(command: string, args: string[] = []): IAgentAction {
  return {
    type: 'EXEC_SYS',
    payload: {
      command,
      args,
    },
  };
}

/**
 * Creates a NAVIGATE action.
 */
export function createNavigateAction(path: string, params?: Record<string, any>): IAgentAction {
  return {
    type: 'NAVIGATE',
    payload: {
      path,
      params,
    },
  };
}

// ==========================================
// VDOM Helpers for Common Patterns
// ==========================================

/**
 * Creates a simple text box component.
 */
export function createTextBox(
  content: string,
  options?: {
    title?: string;
    borderStyle?: 'single' | 'double' | 'round' | 'classic';
    color?: string;
    bold?: boolean;
  }
): UIComponent {
  return {
    type: 'box',
    props: {
      borderStyle: options?.borderStyle ?? 'single',
      title: options?.title,
      padding: 1,
    },
    children: [
      {
        type: 'text',
        props: {
          content,
          color: options?.color,
          bold: options?.bold,
        },
      },
    ],
  };
}

/**
 * Creates a row layout with multiple children.
 */
export function createRow(children: UIComponent[]): UIComponent {
  return {
    type: 'box',
    props: {
      flexDirection: 'row',
    },
    children,
  };
}

/**
 * Creates a column layout with multiple children.
 */
export function createColumn(children: UIComponent[]): UIComponent {
  return {
    type: 'box',
    props: {
      flexDirection: 'column',
    },
    children,
  };
}

/**
 * Creates an error message component.
 */
export function createErrorComponent(message: string): UIComponent {
  return {
    type: 'box',
    props: {
      borderStyle: 'double',
      borderColor: 'red',
      padding: 1,
    },
    children: [
      {
        type: 'text',
        props: {
          content: `Error: ${message}`,
          color: 'red',
        },
      },
    ],
  };
}

/**
 * Creates a success message component.
 */
export function createSuccessComponent(message: string): UIComponent {
  return {
    type: 'box',
    props: {
      borderStyle: 'round',
      borderColor: 'green',
      padding: 1,
    },
    children: [
      {
        type: 'text',
        props: {
          content: message,
          color: 'green',
        },
      },
    ],
  };
}

/**
 * Creates a list component for menus or selections.
 */
export function createList(
  items: Array<{ id: string; label: string; metadata?: Record<string, any> }>,
  options?: {
    title?: string;
    selectedIndex?: number;
  }
): UIComponent {
  return {
    type: 'list',
    props: {
      items,
      title: options?.title,
      selectedIndex: options?.selectedIndex ?? 0,
    },
  };
}

/**
 * Creates an input component for user data entry.
 */
export function createInput(
  options?: {
    label?: string;
    placeholder?: string;
    value?: string;
    type?: 'text' | 'password' | 'number';
    focused?: boolean;
  }
): UIComponent {
  return {
    type: 'input',
    props: {
      label: options?.label,
      placeholder: options?.placeholder,
      value: options?.value ?? '',
      type: options?.type ?? 'text',
      focused: options?.focused ?? false,
    },
  };
}
