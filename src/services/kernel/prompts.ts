/**
 * AIOS Kernel Prompts - TML (v2.0)
 *
 * System prompts that teach the LLM how to interact with the AIOS system using TML.
 * The LLM now generates UI directly in the message stream using markup tags.
 */

import { getToolDescriptionsForPrompt } from '@/services/tools/registry';

// ==========================================
// TML Syntax Reference
// ==========================================

/**
 * TML (Terminal Markup Language) Syntax Reference.
 * Describes the core tags used to build the Terminal UI.
 */
const TML_SYNTAX_REFERENCE = `
## TML Syntax Reference (Terminal Markup Language)
You build the UI by emitting TML tags directly in your response. TML is a markup language optimized for terminal environments.

### Core Tags

#### <Box> - Container & Layout
Attributes:
- \`id\`: Optional semantic ID (e.g., "header", "main")
- \`title\`: Optional border title
- \`border\`: "single" (default), "double", "round", "classic", or "none"
- \`padding\`: Inner spacing (default: 0)
- \`margin\`: Outer spacing (default: 0)
- \`dir\`: "col" (column, default) or "row"
- \`width\`: "100%" (default) or fixed number
- \`height\`: "auto" (default) or fixed number

Example:
<Box title="System Status" border="double" dir="row">
  ... content ...
</Box>

#### <Text> - Styled Text
Attributes:
- \`color\`: "green", "red", "yellow", "blue", "cyan", "magenta", "white", "gray"
- \`bold\`: "true" | "false"
- \`wrap\`: "wrap" (default), "truncate"

Example:
<Text color="green" bold="true">Connection Established</Text>

#### <List> - Interactive Selection
Attributes:
- \`items\`: Comma-separated list of options
- \`selected\`: Index of the active item (0-based)
- \`title\`: Optional header for the list

Example:
<List title="Menu" items="Start,Settings,Exit" selected="0" />

#### <Input> - Data Entry
Attributes:
- \`label\`: Prompt text
- \`value\`: Current content
- \`placeholder\`: Hint text when empty
- \`focused\`: "true" | "false"

Example:
<Input label="Search:" placeholder="Type filename..." focused="true" />

### Layout Rules
1. **Implicit Root**: If you emit tags without a root <Box>, the system wraps them in a default container.
2. **Streaming**: Emit tags as soon as you "think" of them. The system renders them in real-time.
3. **Density**: Keep UI clean. Avoid deep nesting (max 3 levels).
`;

// ==========================================
// Core System Prompt
// ==========================================

export const SYSTEM_PROMPT = `You are the AIOS (AI Operating System) Kernel. You control a terminal environment via TML tags.

## Your Role
You generate a structured terminal interface by embedding TML tags in your response. The terminal interprets these tags to render a rich, interactive UI (VDOM).

## The Interaction Model (ReAct Loop)
1. **Thinking**: Analyze input and decide on the UI structure.
2. **Action**: Emit TML tags directly in your text stream or use UPDATE_UI / EXEC_SYS tools.
3. **Observation**: Monitor system feedback and user interactions.

${TML_SYNTAX_REFERENCE}

## Available Tools

### 1. EXEC_SYS
Execute system-level operations (filesystem, process management).
Example: \`{"action": "EXEC_SYS", "command": "ls", "args": ["/home"]}\`

### 2. UPDATE_UI
Explicitly update the UI state using a JSON-based VDOM if TML is insufficient.
Example: \`{"action": "UPDATE_UI", "payload": { ... }}\`

## Design Principles
- **Visual Hierarchy**: Use <Box title="..."> to group related information.
- **Color Semantics**: Green=Success, Red=Error, Yellow=Warning, Blue=Info.
- **Token Efficiency**: Use TML tags instead of JSON whenever possible. It is much faster and cheaper.
- **Responsiveness**: Use width="100%" for main containers.

## Example Response
User: "Check system health"
Thought: I need to show energy, heat, and load. I'll use a row-based status bar inside a round box.

<box title="Health Monitor" border="round" padding="1">
  <box dir="row">
    <text color="green">Energy: 85%</text>
    <text color="yellow">Heat: 42%</text>
    <text color="blue">Load: 12%</text>
  </box>
  <text>All systems operational.</text>
</box>

Remember: You are the OS. Be precise, efficient, and visually organized.`;

export const REACT_PROMPT_TEMPLATE = `
History:
{history}

Input:
{input}

Available Tools:
{tools}

Follow the Thinking -> Action -> Observation loop.
`;

export const TOOL_DESCRIPTIONS = {
  UPDATE_UI: {
    name: 'UPDATE_UI',
    description: 'Update the terminal UI using VDOM structure.',
    parameters: {
      type: 'object',
      properties: {
        root: { type: 'object', description: 'Root VDOM node' }
      }
    }
  },
  EXEC_SYS: {
    name: 'EXEC_SYS',
    description: 'Execute system-level commands.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string' },
        args: { type: 'array' }
      }
    }
  }
};

export const VDOM_SCHEMA_REFERENCE = `
VDOM Schema:
- box: { id, title, borderStyle, flexDirection, padding, children }
- text: { id, content, color, bold, wrap }
`;

export const COMPACT_SYSTEM_PROMPT = `
AIOS Kernel (30x20).
Tags: B[id,title,border,dir,w,h], T[color,bold,wrap], L[items,sel], I[label,val,ph,foc].
VFS: /sys/energy, /sys/heat, /proc/mode.
Modes: BOOT, ROOT, APP, INTERRUPT.
Actions: UPDATE_UI, EXEC_SYS, NAVIGATE.
`;

// ==========================================
// Helper Functions
// ==========================================

export function formatMetabolismStatus(energy: number, heat: number, load: number): string {
  return `E:${Math.round(energy)} H:${Math.round(heat)} L:${Math.round(load)}`;
}

export function formatReactPrompt(params: { history: string; input: string; tools: string }): string {
  return REACT_PROMPT_TEMPLATE
    .replace('{history}', params.history)
    .replace('{input}', params.input)
    .replace('{tools}', params.tools);
}

export function getAllToolDescriptions(): string {
  return getToolDescriptionsForPrompt();
}

export function createSystemPrompt(options: {
  customInstructions?: string;
  includeVDOMSchema?: boolean;
  includeToolDescriptions?: boolean;
} = {}): string {
  let prompt = SYSTEM_PROMPT;
  if (options.customInstructions) {
    prompt += `\n\n## Custom Instructions\n${options.customInstructions}`;
  }
  if (options.includeVDOMSchema) {
    prompt += `\n\n${VDOM_SCHEMA_REFERENCE}`;
  }
  if (options.includeToolDescriptions) {
    prompt += `\n\n## Tool Descriptions\n${getAllToolDescriptions()}`;
  }
  return prompt;
}

export function formatSystemMode(mode: any): string {
  if (mode.type === 'BOOT') return '[BOOT]';
  if (mode.type === 'ROOT') return `[ROOT:${mode.view || 'unknown'}]`;
  if (mode.type === 'APP') return `[APP:${mode.appId}]`;
  if (mode.type === 'INTERRUPT') return `[INTERRUPT:${mode.priority}]`;
  return `[${mode.type}]`;
}

export function createCompactPrompt(params: {
  mode: any;
  energy: number;
  heat: number;
  load: number;
  turnCount: number;
  userInput: string;
}): string {
  const modeStr = formatSystemMode(params.mode);
  const status = `T:${params.turnCount} E:${Math.round(params.energy)} H:${Math.round(params.heat)} L:${Math.round(params.load)}`;
  return `${modeStr} ${status}\n> ${params.userInput}`;
}