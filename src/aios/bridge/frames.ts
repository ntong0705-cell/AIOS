/**
 * AIOS Bridge Frame Builders
 * VDOM construction utilities for rendering session states.
 *
 * Builds IUIState VDOM trees for different frame types:
 * - thinking: Processing state display
 * - tool_call: Tool execution notification
 * - tool_result: Tool execution result
 * - error: Error state display
 */

import type { ISession, IUIState, IVirtualNode } from '../protocol/core';
import type { ToolResult } from '../kernel/types';

// ==========================================
// Helper Functions
// ==========================================

/**
 * Truncate text to maximum length.
 */
function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

/**
 * Create a session info text node for display.
 */
function createSessionInfoNode(sessionId: string): IVirtualNode {
  return {
    type: 'text',
    id: 'session-info',
    props: {
      content: `Session: ${sessionId.slice(0, 16)}...`,
      color: 'gray',
    },
  };
}

// ==========================================
// Frame Builders
// ==========================================

/**
 * Build a "thinking" frame VDOM.
 */
export function buildThinkingFrame(
  session: ISession,
  thought?: string
): IUIState {
  return {
    root: {
      type: 'box',
      id: 'thinking',
      props: {
        borderStyle: 'single',
        borderColor: 'yellow',
        title: ' AIOS ',
        flexDirection: 'column',
        padding: 1,
      },
      children: [
        {
          type: 'text',
          id: 'thinking-text',
          props: {
            content: thought || 'Thinking...',
            color: 'yellow',
          },
        },
        createSessionInfoNode(session.id),
      ],
    },
    focusedId: 'thinking',
    theme: session.ui.theme,
    lastUpdated: Date.now(),
  };
}

/**
 * Build a tool call frame VDOM.
 */
export function buildToolCallFrame(
  session: ISession,
  toolName: string,
  parameters: Record<string, any>
): IUIState {
  return {
    root: {
      type: 'box',
      id: 'tool-call',
      props: {
        borderStyle: 'single',
        borderColor: 'cyan',
        title: ` Calling: ${toolName} `,
        flexDirection: 'column',
        padding: 1,
      },
      children: [
        {
          type: 'text',
          id: 'tool-name',
          props: {
            content: `Executing ${toolName}...`,
            color: 'cyan',
            bold: true,
          },
        },
        {
          type: 'text',
          id: 'tool-params',
          props: {
            content: truncateText(JSON.stringify(parameters, null, 2), 200),
            color: 'gray',
          },
        },
        createSessionInfoNode(session.id),
      ],
    },
    focusedId: 'tool-call',
    theme: session.ui.theme,
    lastUpdated: Date.now(),
  };
}

/**
 * Build a tool result frame VDOM.
 */
export function buildToolResultFrame(
  session: ISession,
  toolName: string,
  result: ToolResult
): IUIState {
  const success = result.success;

  return {
    root: {
      type: 'box',
      id: 'tool-result',
      props: {
        borderStyle: 'single',
        borderColor: success ? 'green' : 'red',
        title: ` Result: ${toolName} `,
        flexDirection: 'column',
        padding: 1,
      },
      children: [
        {
          type: 'text',
          id: 'tool-status',
          props: {
            content: success ? '✓ Success' : '✗ Failed',
            color: success ? 'green' : 'red',
            bold: true,
          },
        },
        {
          type: 'text',
          id: 'tool-result-data',
          props: {
            content: success
              ? truncateText(JSON.stringify(result.data, null, 2), 200)
              : result.error || 'Unknown error',
            color: success ? 'white' : 'red',
          },
        },
        createSessionInfoNode(session.id),
      ],
    },
    focusedId: 'tool-result',
    theme: session.ui.theme,
    lastUpdated: Date.now(),
  };
}

/**
 * Build an error frame VDOM.
 */
export function buildErrorFrame(errorMessage: string, theme: 'dark' | 'light' = 'dark'): IUIState {
  return {
    root: {
      type: 'box',
      id: 'error',
      props: {
        borderStyle: 'single',
        borderColor: 'red',
        title: ' Error ',
        flexDirection: 'column',
        padding: 1,
      },
      children: [
        {
          type: 'text',
          id: 'error-title',
          props: {
            content: 'An error occurred:',
            color: 'red',
            bold: true,
          },
        },
        {
          type: 'text',
          id: 'error-message',
          props: {
            content: errorMessage,
            color: 'red',
          },
        },
      ],
    },
    focusedId: 'error',
    theme,
    lastUpdated: Date.now(),
  };
}

/**
 * Build a simple text frame VDOM.
 */
export function buildTextFrame(
  content: string,
  options?: {
    title?: string;
    color?: string;
    borderColor?: string;
    borderStyle?: 'single' | 'double' | 'round' | 'classic' | 'none';
    theme?: 'dark' | 'light';
  }
): IUIState {
  const { title = ' AIOS ', color, borderColor = 'gray', borderStyle = 'single', theme = 'dark' } = options || {};

  return {
    root: {
      type: 'box',
      id: 'text-frame',
      props: {
        borderStyle,
        borderColor,
        title,
        flexDirection: 'column',
        padding: 1,
      },
      children: [
        {
          type: 'text',
          id: 'content',
          props: {
            content,
            color,
          },
        },
      ],
    },
    focusedId: 'text-frame',
    theme,
    lastUpdated: Date.now(),
  };
}
