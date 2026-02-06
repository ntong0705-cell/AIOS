/**
 * AIOS Kernel Tools
 *
 * Tool definitions for the ReAct agent.
 * Tools allow the agent to interact with the system - updating UI, executing commands, etc.
 */

import { z } from 'zod';
import type { ISession, IAgentAction, IVirtualNode } from '../protocol/core';
import type { ToolDefinition, ToolResult, UIComponent } from './types';
import { UIComponentSchema } from '../protocol/schema';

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
 * Schema for sys_op tool parameters.
 */
export const SysOpParamsSchema = z.object({
  command: z.enum(['clear', 'echo', 'navigate', 'set_context']).describe('System command to execute'),
  args: z.array(z.string()).optional().describe('Command arguments'),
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
  const action: IAgentAction = {
    type: 'UPDATE_UI',
    payload: {
      root: params.root as IVirtualNode,
      focusedId: params.focusedId,
    },
  };

  return {
    success: true,
    data: {
      message: 'UI updated successfully',
      componentType: (params.root as { type?: string }).type ?? 'unknown',
    },
    action,
    actions: [action],
  };
}

/**
 * sys_op tool: Executes a system operation.
 */
export async function executeSysOp(
  params: z.infer<typeof SysOpParamsSchema>,
  session: ISession
): Promise<ToolResult> {
  const { command, args = [] } = params;

  // Validate command
  const allowedCommands = ['clear', 'echo', 'navigate', 'set_context'];
  if (!allowedCommands.includes(command)) {
    return {
      success: false,
      error: `Unknown command: ${command}. Allowed commands: ${allowedCommands.join(', ')}`,
    };
  }

  // Note: 'exec' command removed for security until properly sandboxed

  // Create the action
  const action: IAgentAction = {
    type: 'EXEC_SYS',
    payload: {
      command,
      args,
    },
  };

  // Handle specific commands with immediate feedback
  let data: Record<string, any> = { command, args };

  switch (command) {
    case 'clear':
      data = { ...data, message: 'Screen cleared' };
      break;
    case 'echo':
      data = { ...data, message: args.join(' ') };
      break;
    case 'navigate':
      if (args.length === 0) {
        return {
          success: false,
          error: 'navigate command requires a path argument',
        };
      }
      data = { ...data, path: args[0] };
      break;
    case 'set_context':
      if (args.length < 2) {
        return {
          success: false,
          error: 'set_context requires key and value arguments',
        };
      }
      data = { ...data, key: args[0], value: args[1] };
      break;
  }

  return {
    success: true,
    data,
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
  description: `Execute a system operation command.

Available commands:
- clear: Clear the terminal screen
- echo [message]: Print a message to the system log
- set_context [key] [value]: Set a context variable

Use these for system-level operations that don't directly affect the UI or navigation.`,
  parameters: {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        description: 'Command name (clear, echo, set_context)',
      },
      args: {
        type: 'array',
        items: { type: 'string' },
        description: 'Command arguments',
      },
    },
    required: ['command'],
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
 */
export function createUpdateUIAction(
  component: UIComponent,
  focusedId?: string
): IAgentAction {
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
