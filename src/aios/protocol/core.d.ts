/**
 * AIOS Core Protocol Definitions
 * This file defines the "Shape" of the system.
 */

// ==========================================
// 1. Virtual DOM (The UI Contract)
// ==========================================

export type UIComponentType = 'box' | 'text' | 'list' | 'input';

export interface IVirtualNode {
    id?: string; // Semantic ID (e.g., "submit-btn")
    type: UIComponentType;
    props: Record<string, any>;
    children?: IVirtualNode[];
}

export interface IBox extends IVirtualNode {
    type: 'box';
    props: {
        flexDirection?: 'row' | 'column';
        padding?: number;
        margin?: number;
        borderStyle?: 'single' | 'double' | 'round' | 'classic';
        borderColor?: string;
        title?: string;
        width?: number | string;
        height?: number | string;
    };
}

export interface IText extends IVirtualNode {
    type: 'text';
    props: {
        content: string;
        color?: string;
        bold?: boolean;
        wrap?: 'wrap' | 'truncate' | 'truncate-end';
    };
}

export interface IList extends IVirtualNode {
    type: 'list';
    props: {
        items: Array<{ id: string; label: string; metadata?: Record<string, any> }>;
        selectedIndex?: number;
        title?: string;
    };
}

export interface IInput extends IVirtualNode {
    type: 'input';
    props: {
        placeholder?: string;
        value?: string;
        label?: string;
        type?: 'text' | 'password' | 'number';
        focused?: boolean;
    };
}

// Root state object
export interface IUIState {
    root: IVirtualNode;
    focusedId?: string;
    theme?: 'dark' | 'light';
    lastUpdated: number;
}

// ==========================================
// 2. Kernel Interfaces (The Brain Contract)
// ==========================================

export interface ISession {
    id: string;
    ui: IUIState;
    history: any[]; // Chat history
    context: Record<string, any>; // Arbitrary memory
    turnCount: number; // Number of conversation turns
}

export interface IAgentAction {
    type: 'UPDATE_UI' | 'EXEC_SYS' | 'NAVIGATE';
    payload: any;
}

// ==========================================
// 3. Renderer Interfaces (The View Contract)
// ==========================================

export interface IRenderer {
    /**
     * Transforms a Virtual DOM state into a visual string snapshot.
     */
    render(state: IUIState): string;

    /**
     * Returns the physical dimensions of the virtual screen.
     */
    getDimensions(): { width: number; height: number };
}
