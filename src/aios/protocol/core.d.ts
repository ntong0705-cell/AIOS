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
    // Layout & Semantics
    flexWeight?: number; // Relative weight for 30x20 grid layout
    semanticRole?: string; // Role-based context (e.g., "status", "nav", "alert")
}

export interface IBox extends IVirtualNode {
    type: 'box';
    props: {
        flexDirection?: 'row' | 'column';
        padding?: number;
        margin?: number;
        borderStyle?: 'single' | 'double' | 'round' | 'classic' | 'none';
        borderColor?: string;
        title?: string;
        width?: number | string;
        height?: number | string;
        compact?: boolean; // If true, minimizes spacing for 30x20 mode
        _refIndex?: string; // Auto-generated ref index (e.g., "(1)" or "[A]")
    };
}

export interface IText extends IVirtualNode {
    type: 'text';
    props: {
        content: string;
        color?: string;
        bold?: boolean;
        wrap?: 'wrap' | 'truncate' | 'truncate-end';
        animation?: 'typewriter' | 'blink' | 'glitch'; // Immersive feedback
        _refIndex?: string; // Auto-generated ref index (e.g., "(1)" or "[A]")
    };
}

export interface IList extends IVirtualNode {
    type: 'list';
    props: {
        items: Array<{ id: string; label: string; metadata?: Record<string, any> }>;
        selectedIndex?: number;
        title?: string;
        columns?: 1 | 2; // Support for 2-column mode in small screens
        _refIndex?: string; // Auto-generated ref index (e.g., "(1)" or "[A]")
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
        _refIndex?: string; // Auto-generated ref index (e.g., "(1)" or "[A]")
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

export type SystemMode = 
    | { type: 'BOOT' }
    | { type: 'ROOT'; view: 'launcher' | 'dashboard' }
    | { type: 'APP'; appId: string; appState: any }
    | { type: 'INTERRUPT'; priority: number; message: string; origin: string };

export interface ISession {
    id: string;
    mode: SystemMode;
    metabolism: {
        energy: number; // 0-100, Token budget / metabolism
        heat: number;   // Reasoning density
        load: number;   // Context/VDOM complexity
    };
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
