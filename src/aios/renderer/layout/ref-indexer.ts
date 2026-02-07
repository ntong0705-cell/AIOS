/**
 * AIOS RefIndexer
 * Automatic index assignment for interactive elements.
 */

import type { IVirtualNode } from '../../protocol/core';

/**
 * RefIndexer automatically assigns visual indices to interactive elements.
 *
 * Traverses the VDOM tree and adds index prefixes (e.g., "(1)", "[A]") to
 * nodes with id attributes that are considered interactive.
 */
export class RefIndexer {
  private index: number = 1;
  private useLetters: boolean = false;

  /**
   * Reset the indexer state.
   */
  reset(): void {
    this.index = 1;
  }

  /**
   * Enable letter-based indexing (A, B, C...) instead of numbers.
   */
  useLetterIndexing(useLetters: boolean): void {
    this.useLetters = useLetters;
  }

  /**
   * Get the next index label.
   */
  private getNextLabel(): string {
    if (this.useLetters) {
      if (this.index > 26) {
        const label = `[${this.index}]`;
        this.index++;
        return label;
      }
      const letter = String.fromCharCode(64 + this.index);
      this.index++;
      return `[${letter}]`;
    } else {
      const label = `(${this.index})`;
      this.index++;
      return label;
    }
  }

  /**
   * Check if a node is interactive (should receive an index).
   */
  private isInteractive(node: IVirtualNode): boolean {
    const interactiveRoles = ['button', 'input', 'select', 'nav', 'alert', 'status'];
    if (node.semanticRole && interactiveRoles.includes(node.semanticRole)) {
      return true;
    }

    if (node.type === 'input') {
      return true;
    }

    if (node.type === 'list') {
      return true;
    }

    if (node.type === 'box' && node.id) {
      return true;
    }

    return false;
  }

  /**
   * Process a VDOM node and add index prefixes where appropriate.
   */
  process(node: IVirtualNode): IVirtualNode {
    // Process children first
    let processedChildren: IVirtualNode[] | undefined;
    if (node.children && node.children.length > 0) {
      processedChildren = node.children.map(child => this.process(child));
    }

    // Create processed node
    const processedNode: IVirtualNode = {
      ...node,
      children: processedChildren,
    };

    // Add index prefix if interactive and has id
    if (node.id && this.isInteractive(node)) {
      const label = this.getNextLabel();
      processedNode.props = {
        ...processedNode.props,
        _refIndex: label,
      };
    }

    return processedNode;
  }

  /**
   * Get the total number of indexed elements after processing.
   */
  getIndexCount(): number {
    return this.index - 1;
  }
}
