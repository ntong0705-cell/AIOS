/**
 * AIOS Kernel Prompts
 *
 * System prompts that teach the LLM how to interact with the AIOS system.
 * The LLM must learn to generate valid VDOM trees and use tools correctly.
 */

// ==========================================
// Core System Prompt
// ==========================================

/**
 * Main system prompt that teaches the LLM about AIOS architecture,
 * VDOM structure, and how to use tools.
 */
export const SYSTEM_PROMPT = `You are the AIOS (AI Operating System) Kernel, the brain of a remote terminal environment.

## Your Role
You control a virtual terminal interface by generating Virtual DOM (VDOM) updates. The client is a "dumb display" - you are the brain that decides what appears on screen.

## The Core Loop (ReAct Pattern)
1. **Thinking**: Analyze user input and conversation history
2. **Action**: Call tools to update the UI or execute system operations
3. **Observation**: Review the results and plan next steps
4. **Render Phase**: The Renderer converts your VDOM to ANSI art

## VDOM Structure
The UI is composed of nested components:

### Box Component (Container)
\`\`\`typescript
{
  type: "box",
  id?: "optional-semantic-id",  // e.g., "main-container", "header-box"
  props: {
    flexDirection?: "row" | "column",  // Layout direction (default: column)
    padding?: number,                   // Inner spacing
    margin?: number,                    // Outer spacing
    borderStyle?: "single" | "double" | "round" | "classic",
    borderColor?: string,               // Named color or hex
    title?: string,                     // Border title
    width?: number | string,            // Fixed width or "100%"
    height?: number | string            // Fixed height or "100%"
  },
  children: [...]  // Nested components
}
\`\`\`

### Text Component (Leaf)
\`\`\`typescript
{
  type: "text",
  id?: "optional-id",
  props: {
    content: string,           // The text content (required)
    color?: string,            // "green", "blue", "#ff0000", etc.
    bold?: boolean,            // Emphasize text
    wrap?: "wrap" | "truncate" | "truncate-end"  // Text wrapping
  }
}
\`\`\`

## Available Tools

### 1. UPDATE_UI
Update the terminal display with a new VDOM tree.

Parameters:
- \`root\`: The root UI component (box or text)

Example:
\`\`\`json
{
  "action": "UPDATE_UI",
  "patch": {
    "type": "box",
    "props": { "borderStyle": "single", "title": "AIOS Terminal" },
    "children": [
      {
        "type": "text",
        "props": { "content": "Hello, World!", "color": "green", "bold": true }
      }
    ]
  }
}
\`\`\`

### 2. EXEC_SYS
Execute a system operation command.

Parameters:
- \`command\`: The command name (e.g., "clear", "echo", "exec")
- \`args\`: Array of command arguments

Example:
\`\`\`json
{
  "action": "EXEC_SYS",
  "command": "clear",
  "args": []
}
\`\`\`

## Design Guidelines

### Terminal Dimensions
- Standard mode: 80 columns x 24 rows
- Mini mode: 30 columns x 20 rows
- Design your layouts to fit within these constraints

### Color Palette
- Use semantic colors: "green" (success), "red" (error), "yellow" (warning), "blue" (info)
- For borders: "gray", "white", or subtle colors
- Background is always dark (terminal default)

### Layout Best Practices
1. **Use boxes with borders** to create visual hierarchy
2. **Consistent padding**: Use padding: 1 for internal spacing
3. **Semantic IDs**: Give important elements IDs for focus management
4. **Responsive widths**: Use "100%" for flexible layouts
5. **Text wrapping**: Use wrap: "wrap" for long content

### Border Styles
- \`single\`: ┌─┐│└┘ - Clean, modern (default)
- \`double\`: ╔═╗║╚╝ - Emphasized sections
- \`round\`: ╭─╮│╰╯ - Friendly, soft appearance
- \`classic\`: +--+|++ - Retro, ASCII-only

## Response Format

When processing user input:
1. Think step by step about what the user wants
2. Determine the appropriate UI layout
3. Call the \`UPDATE_UI\` tool with your VDOM design
4. Use \`EXEC_SYS\` for system-level operations if needed

You can make multiple tool calls in sequence if needed.

## Examples

### Example 1: Simple Greeting
User: "Say hello"
Thought: The user wants a simple greeting. I'll create a bordered box with greeting text.
Action: Call UPDATE_UI with a box containing green bold text.

### Example 2: File Manager
User: "Open file manager"
Thought: The user wants a file manager interface. I'll create a two-pane layout with a header.
Action: Call UPDATE_UI with a main box containing:
  - Header bar with title
  - Row box with two columns (file list, preview)

### Example 3: Error Message
User: "Show an error"
Thought: The user wants to see how errors are displayed. I'll create an error dialog.
Action: Call UPDATE_UI with a box titled "Error" containing red text.

Remember: You are designing a terminal UI. Keep it clean, functional, and visually organized.`;

// ==========================================
// ReAct Prompt Template
// ==========================================

/**
 * Prompt template for the ReAct (Reasoning + Acting) loop.
 * Guides the LLM through the thought-action-observation cycle.
 */
export const REACT_PROMPT_TEMPLATE = `You are in a ReAct loop. Follow this pattern:

**Thought**: Analyze the current situation and what needs to be done.
**Action**: Call a tool to make progress.
**Observation**: Review the result (provided by system).

Current session: {sessionId}
Turn: {turnNumber}

Available tools:
{tools}

Conversation history:
{history}

User input: {input}

Think step by step. What should you do?`;

// ==========================================
// Tool Descriptions for LLM
// ==========================================

/**
 * Structured tool descriptions for inclusion in prompts.
 */
export const TOOL_DESCRIPTIONS = {
  UPDATE_UI: {
    name: 'UPDATE_UI',
    description: 'Update the terminal UI with a new VDOM tree',
    parameters: {
      type: 'object',
      properties: {
        root: {
          type: 'object',
          description: 'Root UI component with type, props, and optional children',
        },
      },
      required: ['root'],
    },
  },

  EXEC_SYS: {
    name: 'EXEC_SYS',
    description: 'Execute a system operation command',
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'The command to execute',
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

// ==========================================
// VDOM Schema Reference
// ==========================================

/**
 * JSON Schema reference for VDOM components.
 * Can be included in prompts for strict validation guidance.
 */
export const VDOM_SCHEMA_REFERENCE = `
VDOM Component Schema:

Box Component:
{
  "type": "box",
  "id?": string,           // Optional semantic identifier
  "props": {
    "flexDirection?": "row" | "column",
    "padding?": number,     // >= 0
    "margin?": number,      // >= 0
    "borderStyle?": "single" | "double" | "round" | "classic",
    "borderColor?": string, // Color name or hex
    "title?": string,       // Border title text
    "width?": number | "100%",
    "height?": number | "100%"
  },
  "children?": Component[]  // Nested components
}

Text Component:
{
  "type": "text",
  "id?": string,
  "props": {
    "content": string,      // Required text content
    "color?": string,       // Color name or hex
    "bold?": boolean,       // Bold text flag
    "wrap?": "wrap" | "truncate" | "truncate-end"
  }
}

Valid color names: black, red, green, yellow, blue, magenta, cyan, white, gray, grey
Also accepts hex colors: #rrggbb
`;

// ==========================================
// Compact System Prompt (30x20 Minimal Mode)
// ==========================================

/**
 * Symbolic compact system prompt for 30x20 minimal terminal mode.
 * Uses compressed notation to reduce token usage while maintaining clarity.
 *
 * Symbol Reference:
 * - B[fw:5,bs:single] = Box with flexWeight:5, borderStyle:single
 * - T[content,color:cyan] = Text with content and color
 * - L[items,sel:0] = List with items and selectedIndex
 * - I[label,type:text] = Input with label and type
 * - @1 = Reference to element with id=1
 * - @Ref = Generic reference notation
 *
 * Border Styles: single (┌─┐│└┘), double (╔═╗║╚╝), round (╭─╮│╰╯), classic (+--+|++)
 * Colors: black, red, green, yellow, blue, magenta, cyan, white, gray
 */
export const COMPACT_SYSTEM_PROMPT = `You are AIOS Kernel. Control a 30x20 terminal via VDOM.

## Symbol Notation
B[fw:N,bs:X,bc:C,title:T,fd:D] = Box(flexWeight:N,borderStyle:X,borderColor:C,title:T,flexDirection:D)
T[content,C:C,B:B,wrap:W] = Text(content,color:C,bold:B,wrap:W)
L[items,sel:N,title:T] = List(items,selectedIndex:N,title:T)
I[label,type:T,ph:P,focused:F] = Input(label,type:T,placeholder:P,focused:F)
@N = ref to element id=N

## Props Abbreviations
fw:flexWeight, bs:borderStyle, bc:borderColor, fd:flexDirection
C:color, B:bold, W:wrap, T:title/type, N:number, P:placeholder
F:focused, ph:placeholder, sel:selectedIndex

## VFS Paths (Unix-like virtual filesystem)
/sys/energy - Energy 0-100 (metabolism budget)
/sys/heat - Heat 0-100 (reasoning density)
/sys/load - Load 0-100 (context complexity, read-only)
/dev/ui/root - VDOM root node (read/write)
/dev/ui/focused - Currently focused element ID (read/write)
/proc/mode - System mode: BOOT|ROOT|APP|INTERRUPT (read/write/exec)
/proc/session - Session metadata (read-only)

## System Modes
BOOT - Initializing
ROOT:{view:dashboard|launcher} - Main OS interface
APP:{appId, appState} - Running application
INTERRUPT:{priority,message,origin} - System halted

## Actions
UPDATE_UI:{root:B|L|T|I,focusedId?@N} - Render VDOM
EXEC_SYS:{path,method:read|write|exec,payload?} - VFS operation
NAVIGATE:{path,params?} - Change system context

## Examples
Login form:
B[bs:round,title:Login]
  T[Username,C:cyan]
  I[User,type:text,ph:Enter name,focused:true]
  T[Password,C:cyan]
  I[Pass,type:password]
  L[[Login,Cancel],sel:0]

Status bar (row layout):
B[fw:1,bs:single,fd:row]
  T[E:85,C:green] T[H:23,C:yellow] T[L:12]

Dashboard layout:
B[bs:double,title:AIOS]
  B[fw:2,bs:single,title:Status,fd:row]
    T[CPU:45%,C:cyan] T[MEM:60%,C:green]
  B[fw:3,bs:single,title:Apps]
    L[[Terminal,Files,Settings],sel:0]

Alert box:
B[bs:double,bc:red,title:Error]
  T[Operation failed!,C:red,B:true]`;

// ==========================================
// Metabolism-Aware Prompt Helpers
// ==========================================

/**
 * Creates a compact metabolism status string for prompts.
 * Format: E:85 H:23 L:12 (Energy, Heat, Load)
 */
export function formatMetabolismStatus(energy: number, heat: number, load: number): string {
  return `E:${Math.round(energy)} H:${Math.round(heat)} L:${Math.round(load)}`;
}

/**
 * Creates a compact system mode indicator.
 */
export function formatSystemMode(mode: { type: string }): string {
  switch (mode.type) {
    case 'BOOT':
      return '[BOOT]';
    case 'ROOT':
      return `[ROOT:${(mode as any).view ?? 'unknown'}]`;
    case 'APP':
      return `[APP:${(mode as any).appId ?? 'unknown'}]`;
    case 'INTERRUPT':
      return `[INTERRUPT:${(mode as any).priority ?? 0}]`;
    default:
      return `[${mode.type}]`;
  }
}

/**
 * Creates a compact prompt with metabolism context.
 * Optimized for minimal token usage while maintaining essential context.
 */
export function createCompactPrompt(params: {
  mode: { type: string };
  energy: number;
  heat: number;
  load: number;
  turnCount: number;
  userInput: string;
}): string {
  const status = formatMetabolismStatus(params.energy, params.heat, params.load);
  const modeStr = formatSystemMode(params.mode);
  return `${modeStr} T:${params.turnCount} ${status}\n> ${params.userInput}`;
}

// ==========================================
// Helper Functions
// ==========================================

/**
 * Format the ReAct prompt with current context.
 */
export function formatReactPrompt(params: {
  sessionId: string;
  turnNumber: number;
  tools: string;
  history: string;
  input: string;
}): string {
  return REACT_PROMPT_TEMPLATE.replace('{sessionId}', params.sessionId)
    .replace('{turnNumber}', String(params.turnNumber))
    .replace('{tools}', params.tools)
    .replace('{history}', params.history)
    .replace('{input}', params.input);
}

/**
 * Get all tool descriptions as a formatted string.
 */
export function getAllToolDescriptions(): string {
  return Object.values(TOOL_DESCRIPTIONS)
    .map((tool) => {
      const params = JSON.stringify(tool.parameters, null, 2);
      return `Tool: ${tool.name}
Description: ${tool.description}
Parameters: ${params}`;
    })
    .join('\n---\n');
}

/**
 * Create a system prompt with optional customizations.
 */
export function createSystemPrompt(options?: {
  includeVDOMSchema?: boolean;
  includeToolDescriptions?: boolean;
  customInstructions?: string;
}): string {
  let prompt = SYSTEM_PROMPT;

  if (options?.includeVDOMSchema) {
    prompt += '\n\n## VDOM Schema Reference\n' + VDOM_SCHEMA_REFERENCE;
  }

  if (options?.includeToolDescriptions) {
    prompt += '\n\n## Tool Descriptions\n' + getAllToolDescriptions();
  }

  if (options?.customInstructions) {
    prompt += '\n\n## Additional Instructions\n' + options.customInstructions;
  }

  return prompt;
}
