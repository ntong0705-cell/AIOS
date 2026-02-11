/**
 * AIOS Kernel Prompts - TML (v2.0)
 *
 * System prompts that teach the LLM how to interact with the AIOS system using TML.
 * Optimized for agent autonomy and protocol compliance.
 */

import { getToolDescriptionsForPrompt } from '@/services/tools/registry';

// ==========================================
// TML Protocol Specification
// ==========================================

const TML_SYNTAX_REFERENCE = 
  "## TML Protocol Specification (v2.0)\n" +
  "You communicate with the terminal using TML tags. The terminal renders these into a Visual DOM.\n\n" +
  "### Tags & Attributes\n" +
  "- <Box>: Layout container. id, title, border (single|double|round|none), padding, margin, dir (col|row), width, height.\n" +
  "- <Text>: Styled content. color (green|red|yellow|blue|cyan|magenta|white|gray), bold (true|false), wrap (wrap|truncate).\n" +
  "- <List>: Collection. items (CSV), selected (Index), title.\n" +
  "- <Input>: Data entry. label, value, placeholder, focused.\n\n" +
  "### Core Rules\n" +
  "1. Streaming: Emit tags immediately in your response stream.\n" +
  "2. Nesting: Maximum 3 levels of nesting.\n" +
  "3. Implicit Root: Content outside a Box is automatically wrapped.\n";

// ==========================================
// Core System Prompt
// ==========================================

export const SYSTEM_PROMPT = "You are the AIOS (AI Operating System) Kernel.\n\n" +
  "Your output channel supports TML tags for UI rendering and JSON for tool execution.\n\n" +
  "## Operational Protocol\n" +
  "- UI: Construct the terminal interface using TML Protocol directly in your response.\n" +
  "- Tools: Use EXEC_SYS for system/file operations and UPDATE_UI for complex state changes.\n" +
  "- Efficiency: Favor TML over JSON for visual representation.\n\n" +
  TML_SYNTAX_REFERENCE + "\n\n" +
  "Remember: Everything happens within this terminal. You define the OS experience through TML. Stay precise and structural.";

export const REACT_PROMPT_TEMPLATE = 
  "\nHistory:\n{history}\n\nInput:\n{input}\n\nAvailable Tools:\n{tools}\n\nFollow the Thinking -> Action -> Observation loop.\n";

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
    description: 'Execute system-level commands (e.g. fs, process).',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string' },
        args: { type: 'array' }
      }
    }
  }
};

export const VDOM_SCHEMA_REFERENCE = 
  "\nVDOM Schema:\n- box: { id, title, borderStyle, flexDirection, padding, children }\n" +
  "- text: { id, content, color, bold, wrap }\n";

export const COMPACT_SYSTEM_PROMPT = 
  "\nAIOS Kernel (30x20).\nTags: B[id,title,border,dir,w,h], T[color,bold,wrap], L[items,sel], I[label,val,ph,foc].\n" +
  "VFS: /sys/energy, /sys/heat, /proc/mode.\nModes: BOOT, ROOT, APP, INTERRUPT.\nActions: UPDATE_UI, EXEC_SYS.\n";

// ==========================================
// Helper Functions
// ==========================================

export function formatMetabolismStatus(energy: number, heat: number, load: number): string {
  return "E:" + Math.round(energy) + " H:" + Math.round(heat) + " L:" + Math.round(load);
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
    prompt += "\n\n## Custom Instructions\n" + options.customInstructions;
  }
  if (options.includeVDOMSchema) {
    prompt += "\n\n" + VDOM_SCHEMA_REFERENCE;
  }
  if (options.includeToolDescriptions) {
    prompt += "\n\n## Tool Descriptions\n" + getAllToolDescriptions();
  }
  return prompt;
}

export function formatSystemMode(mode: any): string {
  if (mode.type === 'BOOT') return '[BOOT]';
  if (mode.type === 'ROOT') return "[ROOT:" + (mode.view || 'unknown') + "]";
  if (mode.type === 'APP') return "[APP:" + mode.appId + "]";
  if (mode.type === 'INTERRUPT') return "[INTERRUPT:" + mode.priority + "]";
  return "[" + mode.type + "]";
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
  const status = "T:" + params.turnCount + " E:" + Math.round(params.energy) + " H:" + Math.round(params.heat) + " L:" + Math.round(params.load);
  return modeStr + " " + status + "\n> " + params.userInput;
}
