/**
 * AIOS VDOM Helpers
 *
 * Helper functions for creating common VDOM components.
 */

import type { IVirtualNode } from '@/schemas/core';
import type { UIComponent } from '@/schemas/agent';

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
