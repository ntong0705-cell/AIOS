/**
 * Server-Safe TML Renderer
 *
 * A modern renderer that uses the TML pipeline to generate ANSI strings.
 * This is a thin wrapper around the TML rendering engine.
 */

import type { IRenderer, IUIState } from '@/schemas/core';
import { renderTML } from '@/services/tml/pipeline';
import type { ServerRendererConfig } from './types';
import { STANDARD_TERMINAL } from './config';

/**
 * Server-safe renderer that leverages TML for ANSI generation.
 */
export class ServerRenderer implements IRenderer {
  private config: ServerRendererConfig;

  constructor(config: Partial<ServerRendererConfig> = {}) {
    this.config = {
      ...STANDARD_TERMINAL,
      ...config,
    };
  }

  /**
   * Render a UI state to an ANSI string.
   * Leverages the TML pipeline for rendering if content is available,
   * otherwise performs a shim conversion from legacy VDOM.
   */
  render(state: IUIState): string {
    const tmlContent = (state as any).content || this.convertVDOMToTML(state.root);
    
    const result = renderTML(tmlContent, {
      width: this.config.width,
      height: this.config.height
    });

    return result.ansi;
  }

  /**
   * Bridge utility to convert legacy VDOM nodes to TML markup.
   * Provides backward compatibility during the TML 2.0 transition.
   */
  private convertVDOMToTML(node: any): string {
    if (!node) return '';
    
    const type = node.type;
    const props = node.props || {};
    const children = node.children || [];
    
    const attrString = Object.entries(props)
      .filter(([key]) => key !== 'content')
      .map(([key, val]) => `${key}="${val}"`)
      .join(' ');

    const openTag = `<${type}${attrString ? ' ' + attrString : ''}>`;
    const closeTag = `</${type}>`;
    
    if (type === 'text') {
      return `${openTag}${props.content || ''}${closeTag}`;
    }

    const childrenTML = children.map((c: any) => this.convertVDOMToTML(c)).join('');
    return `${openTag}${childrenTML}${closeTag}`;
  }

  /**
   * Get the configured dimensions.
   */
  getDimensions(): { width: number; height: number } {
    return {
      width: this.config.width,
      height: this.config.height,
    };
  }
}

/**
 * Factory functions kept for API compatibility.
 */
export function createServerRenderer(): ServerRenderer {
  return new ServerRenderer(STANDARD_TERMINAL);
}

export function createMiniServerRenderer(): ServerRenderer {
  return new ServerRenderer({ width: 30, height: 20 });
}